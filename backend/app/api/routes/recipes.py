from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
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


@router.post("", response_model=RecipeDetail, status_code=status.HTTP_201_CREATED)
async def create_recipe(body: RecipeWrite, db: AsyncSession = Depends(get_db)) -> Recipe:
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
    await db.commit()
    await db.refresh(recipe)
    return recipe
