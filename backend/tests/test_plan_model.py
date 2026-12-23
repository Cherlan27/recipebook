"""The storage of planned recipes (meal-plan-api spec, design D1, ADR-15)."""

from datetime import date

import pytest
from sqlalchemy import select, text

from app.models import PlannedRecipe, Recipe

pytestmark = pytest.mark.anyio


@pytest.fixture
async def recipe(db_session):
    row = Recipe(nr=1, name="Curry", time_minutes=40)
    db_session.add(row)
    await db_session.commit()
    return row


async def test_entry_stores_name_and_time_of_the_recipe(db_session, recipe):
    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry", time_minutes=40)
    )
    await db_session.commit()
    db_session.expunge_all()

    entry = await db_session.scalar(select(PlannedRecipe))

    assert entry is not None
    assert (entry.date, entry.recipe_id, entry.recipe_name, entry.time_minutes) == (
        date(2026, 12, 24),
        recipe.id,
        "Curry",
        40,
    )


async def test_recipe_row_deleted_directly_in_the_database_keeps_the_entry(db_session, recipe):
    # Scenario "Recipe row is deleted directly in the database" (ADR-15): the
    # database itself keeps the entry with the name and without a recipe.
    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry", time_minutes=40)
    )
    await db_session.commit()

    await db_session.execute(text("DELETE FROM recipes WHERE id = :id"), {"id": recipe.id})
    await db_session.commit()
    db_session.expunge_all()

    entry = await db_session.scalar(select(PlannedRecipe))
    assert entry is not None
    assert entry.recipe_name == "Curry"
    assert entry.recipe_id is None


async def test_the_same_recipe_is_planned_only_once_per_day(db_session, recipe):
    from sqlalchemy.exc import IntegrityError

    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry", time_minutes=40)
    )
    await db_session.commit()

    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry", time_minutes=40)
    )
    with pytest.raises(IntegrityError):
        await db_session.commit()