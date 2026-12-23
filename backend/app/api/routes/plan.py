"""The plan routes (meal-plan-api spec, design D1 and D2, ADR-15)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import PlannedRecipe, Recipe
from app.schemas.plan import PlanWrite, PlannedRecipeEntry

router = APIRouter(prefix="/api/plan")


@router.get("", response_model=list[PlannedRecipeEntry])
async def list_plan(
    start: date = Query(alias="from"),
    end: date = Query(alias="to"),
    db: AsyncSession = Depends(get_db),
) -> list[PlannedRecipeEntry]:
    """All entries from `start` to `end`, both included, by date and insertion order."""
    if start > end:
        raise HTTPException(status_code=422, detail="`from` must not be after `to`")
    # The time is read from the recipe (review R4): the outer join answers
    # null for an entry whose recipe was deleted.
    rows = await db.execute(
        select(PlannedRecipe, Recipe.time_minutes)
        .outerjoin(Recipe, PlannedRecipe.recipe_id == Recipe.id)
        .where(PlannedRecipe.date >= start, PlannedRecipe.date <= end)
        .order_by(PlannedRecipe.date, PlannedRecipe.id)
    )
    return [_entry(entry, time) for entry, time in rows]


@router.post("")
async def add_to_plan(body: PlanWrite, db: AsyncSession = Depends(get_db)) -> Response:
    """Plan a recipe for a day. Adding twice is a success: 201 stores a new entry,
    200 answers the stored one (design D2), so two people can add safely."""
    recipe = await db.get(Recipe, body.recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    result = await db.execute(
        text(
            "INSERT INTO planned_recipes (date, recipe_id, recipe_name) "
            "VALUES (:date, :recipe_id, :recipe_name) "
            "ON CONFLICT(recipe_id, date) DO NOTHING"
        ),
        {
            "date": body.date.isoformat(),
            "recipe_id": recipe.id,
            "recipe_name": recipe.name,
        },
    )
    await db.commit()
    stored = await db.scalar(
        select(PlannedRecipe).where(
            PlannedRecipe.recipe_id == recipe.id, PlannedRecipe.date == body.date
        )
    )
    assert stored is not None  # the insert or an earlier one stored it
    code = (
        status.HTTP_201_CREATED if result.rowcount == 1 else status.HTTP_200_OK
    )
    return Response(
        content=_entry(stored, recipe.time_minutes).model_dump_json(),
        status_code=code,
        media_type="application/json",
    )


def _entry(entry: PlannedRecipe, time_minutes: int | None) -> PlannedRecipeEntry:
    """The API answer of one entry: the stored name, the recipe's current time."""
    return PlannedRecipeEntry(
        id=entry.id,
        date=entry.date,
        recipe_id=entry.recipe_id,
        name=entry.recipe_name,
        time_minutes=time_minutes,
    )


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_plan(id: int, db: AsyncSession = Depends(get_db)) -> None:
    entry = await db.get(PlannedRecipe, id)
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")
    await db.delete(entry)
    await db.commit()