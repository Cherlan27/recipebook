from collections.abc import Awaitable, Callable
from typing import NoReturn

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.recipe_filters import RecipeQuery, apply_filters, recipe_query
from app.db.session import get_db
from app.models import PlannedRecipe, Recipe, Tag
from app.models.tag import normalize_tag_name
from app.photos.storage import delete_versions
from app.schemas import RecipeDetail, RecipeList, RecipeWrite

router = APIRouter(prefix="/api/recipes")


@router.get("", response_model=RecipeList)
async def list_recipes(
    db: AsyncSession = Depends(get_db), query: RecipeQuery = Depends(recipe_query)
) -> RecipeList:
    total = await db.scalar(select(func.count()).select_from(Recipe)) or 0
    stmt = apply_filters(select(Recipe), query).order_by(Recipe.nr)
    items = list((await db.scalars(stmt)).all())
    return RecipeList(items=items, total=total)


@router.get("/{recipe_id}", response_model=RecipeDetail)
async def get_recipe(recipe_id: int, db: AsyncSession = Depends(get_db)) -> Recipe:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return recipe


@router.get("/{recipe_id}/planned-dates", response_model=list[str])
async def planned_dates(recipe_id: int, db: AsyncSession = Depends(get_db)) -> list[str]:
    """All dates on which the recipe is planned, ascending (design D3)."""
    if await db.get(Recipe, recipe_id) is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    rows = await db.scalars(
        select(PlannedRecipe.date)
        .where(PlannedRecipe.recipe_id == recipe_id)
        .order_by(PlannedRecipe.date)
    )
    return [day.isoformat() for day in rows]


async def _resolve_tags(db: AsyncSession, names: list[str]) -> list[Tag]:
    """Map tag names to stored tags: reuse by case-folded name, create what is new.

    New tags go in with `ON CONFLICT DO NOTHING`, so two writes racing on the same
    new tag name reuse the winner's tag instead of failing on the unique constraint.
    """
    resolved: dict[str, Tag] = {}
    for name in names:
        if not name.strip():
            continue
        tag_name, key = normalize_tag_name(name)
        if key in resolved:
            continue
        tag = await db.scalar(select(Tag).where(Tag.name_key == key))
        if tag is None:
            await db.execute(
                text(
                    "INSERT INTO tags (name, name_key) VALUES (:name, :name_key) "
                    "ON CONFLICT(name_key) DO NOTHING"
                ),
                {"name": tag_name, "name_key": key},
            )
            tag = (
                await db.execute(select(Tag).where(Tag.name_key == key))
            ).scalar_one()
        resolved[key] = tag
    return list(resolved.values())


async def _delete_unused_tags(db: AsyncSession) -> None:
    """Remove every tag no recipe carries anymore, in the current transaction (design D5)."""
    await db.flush()  # write pending tag links first, so the DELETE sees the current state
    await db.execute(
        text(
            "DELETE FROM tags WHERE NOT EXISTS "
            "(SELECT 1 FROM recipe_tags WHERE tag_id = tags.id)"
        )
    )


async def _commit_or_conflict(
    db: AsyncSession, nr: int, write: Callable[[], Awaitable[Recipe]]
) -> Recipe:
    """Run the write and commit it; answer 409 when the unique nr constraint catches a race.

    The write includes the pre-check and every flush it triggers, so an `IntegrityError`
    anywhere (design D2) is told apart by the constraint: only `recipes.nr` becomes a 409,
    any other constraint is re-raised.
    """
    try:
        recipe = await write()
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        if "recipes.nr" not in str(exc.orig):
            raise
        await _raise_nr_conflict(db, nr)
    return recipe


async def _raise_nr_conflict(db: AsyncSession, nr: int) -> NoReturn:
    """Answer 409 with the existing recipe that holds the number (design D2).

    The holder may be gone by now; then the body carries only the message, no `recipe`.
    """
    existing = await db.scalar(select(Recipe).where(Recipe.nr == nr))
    if existing is None:
        raise HTTPException(
            status_code=409,
            detail={"message": f"Number {nr} is already used."},
        )
    raise HTTPException(
        status_code=409,
        detail={
            "message": f'Number {nr} is already used by "{existing.name}".',
            "recipe": {"id": existing.id, "name": existing.name},
        },
    )


@router.post("", response_model=RecipeDetail, status_code=status.HTTP_201_CREATED)
async def create_recipe(body: RecipeWrite, db: AsyncSession = Depends(get_db)) -> Recipe:
    async def write() -> Recipe:
        if await db.scalar(select(Recipe.id).where(Recipe.nr == body.nr)) is not None:
            await _raise_nr_conflict(db, body.nr)
        recipe = Recipe(
            nr=body.nr,
            name=body.name,
            effort=body.effort,
            time_minutes=body.time_minutes,
            servings=body.servings,
            kids_favorite=body.kids_favorite,
            ingredients=body.ingredients,
            steps=body.steps,
            source_url=body.source_url,
            meal_prep=body.meal_prep,
            tags=await _resolve_tags(db, body.tags),
        )
        db.add(recipe)
        return recipe

    recipe = await _commit_or_conflict(db, body.nr, write)
    await db.refresh(recipe)
    return recipe


@router.put("/{recipe_id}", response_model=RecipeDetail)
async def replace_recipe(
    recipe_id: int, body: RecipeWrite, db: AsyncSession = Depends(get_db)
) -> Recipe:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    async def write() -> Recipe:
        other_id = await db.scalar(
            select(Recipe.id).where(Recipe.nr == body.nr, Recipe.id != recipe_id)
        )
        if other_id is not None:
            await _raise_nr_conflict(db, body.nr)
        recipe.nr = body.nr
        recipe.name = body.name
        recipe.effort = body.effort
        recipe.time_minutes = body.time_minutes
        recipe.servings = body.servings
        recipe.kids_favorite = body.kids_favorite
        recipe.ingredients = body.ingredients
        recipe.steps = body.steps
        recipe.source_url = body.source_url
        recipe.meal_prep = body.meal_prep
        recipe.tags = await _resolve_tags(db, body.tags)
        await _delete_unused_tags(db)
        # Plan entries show the current name, in the same transaction (ADR-15).
        await db.execute(
            text("UPDATE planned_recipes SET recipe_name = :name WHERE recipe_id = :recipe_id"),
            {"name": body.name, "recipe_id": recipe_id},
        )
        return recipe

    replaced = await _commit_or_conflict(db, body.nr, write)
    await db.refresh(replaced)
    return replaced


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recipe(recipe_id: int, db: AsyncSession = Depends(get_db)) -> None:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    # The entries survive the recipe (ADR-15): the foreign key clears `recipe_id`,
    # and the plan answers their time as null from then on (the join, review R4).
    photo_token = recipe.photo
    await db.delete(recipe)
    await _delete_unused_tags(db)
    await db.commit()
    # The photo files go after the commit (design D4); a file that cannot be
    # deleted is logged inside delete_versions and does not fail the request.
    if photo_token:
        delete_versions(photo_token)