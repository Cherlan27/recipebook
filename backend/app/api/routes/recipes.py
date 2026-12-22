from typing import NoReturn

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import Recipe, Tag
from app.models.tag import normalize_tag_name
from app.schemas import RecipeDetail, RecipeListItem, RecipeWrite

router = APIRouter(prefix="/api/recipes")


@router.get("", response_model=list[RecipeListItem])
async def list_recipes(db: AsyncSession = Depends(get_db)) -> list[Recipe]:
    return list((await db.scalars(select(Recipe).order_by(Recipe.nr))).all())


@router.get("/{recipe_id}", response_model=RecipeDetail)
async def get_recipe(recipe_id: int, db: AsyncSession = Depends(get_db)) -> Recipe:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return recipe


async def _resolve_tags(db: AsyncSession, names: list[str]) -> list[Tag]:
    """Map tag names to stored tags: reuse by case-folded name, create what is new."""
    resolved: dict[str, Tag] = {}
    for name in names:
        if not name.strip():
            continue
        tag_name, key = normalize_tag_name(name)
        if key in resolved:
            continue
        tag = await db.scalar(select(Tag).where(Tag.name_key == key))
        if tag is None:
            tag = Tag(name=tag_name)
            db.add(tag)
            await db.flush()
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


async def _commit_or_conflict(db: AsyncSession, nr: int) -> None:
    try:
        await db.commit()
    except IntegrityError:
        # Two writes at once: the unique nr constraint caught what the check missed.
        await db.rollback()
        await _raise_nr_conflict(db, nr)


async def _raise_nr_conflict(db: AsyncSession, nr: int) -> NoReturn:
    """Answer 409 with the existing recipe that holds the number (design D2)."""
    existing = await db.scalar(select(Recipe).where(Recipe.nr == nr))
    raise HTTPException(
        status_code=409,
        detail={
            "message": f'Number {nr} is already used by "{existing.name}".',
            "recipe": {"id": existing.id, "name": existing.name},
        },
    )


@router.post("", response_model=RecipeDetail, status_code=status.HTTP_201_CREATED)
async def create_recipe(body: RecipeWrite, db: AsyncSession = Depends(get_db)) -> Recipe:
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
        tags=await _resolve_tags(db, body.tags),
    )
    db.add(recipe)
    await _commit_or_conflict(db, body.nr)
    await db.refresh(recipe)
    return recipe


@router.put("/{recipe_id}", response_model=RecipeDetail)
async def replace_recipe(
    recipe_id: int, body: RecipeWrite, db: AsyncSession = Depends(get_db)
) -> Recipe:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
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
    recipe.tags = await _resolve_tags(db, body.tags)
    await _delete_unused_tags(db)
    await _commit_or_conflict(db, body.nr)
    await db.refresh(recipe)
    return recipe


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recipe(recipe_id: int, db: AsyncSession = Depends(get_db)) -> None:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    await db.delete(recipe)
    await _delete_unused_tags(db)
    await db.commit()