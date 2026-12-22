from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import Recipe, Tag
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
        tags=[Tag(name=name) for name in body.tags],
    )
    db.add(recipe)
    await db.commit()
    await db.refresh(recipe)
    return recipe
