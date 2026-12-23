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


async def test_entry_stores_the_name_of_the_recipe(db_session, recipe):
    # Review R4: the entry stores the name only; the time is read from the
    # recipe with an outer join (the API tests cover it).
    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry")
    )
    await db_session.commit()
    db_session.expunge_all()

    entry = await db_session.scalar(select(PlannedRecipe))

    assert entry is not None
    assert (entry.date, entry.recipe_id, entry.recipe_name) == (
        date(2026, 12, 24),
        recipe.id,
        "Curry",
    )


async def test_recipe_row_deleted_directly_in_the_database_keeps_the_entry(db_session, recipe):
    # Scenario "Recipe row is deleted directly in the database" (ADR-15): the
    # database itself keeps the entry with the name and without a recipe.
    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry")
    )
    await db_session.commit()

    await db_session.execute(text("DELETE FROM recipes WHERE id = :id"), {"id": recipe.id})
    await db_session.commit()
    db_session.expunge_all()

    entry = await db_session.scalar(select(PlannedRecipe))
    assert entry is not None
    assert entry.recipe_name == "Curry"
    assert entry.recipe_id is None


async def test_ids_are_not_reused_after_a_deletion(db_session, recipe):
    # Review R12: SQLite gives the highest id again after its row was deleted;
    # a shared plan must not delete the wrong entry because of a reused id.
    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry")
    )
    await db_session.commit()
    first = await db_session.scalar(select(PlannedRecipe))
    first_id = first.id

    await db_session.delete(first)
    await db_session.commit()
    db_session.add(
        PlannedRecipe(date=date(2026, 12, 25), recipe_id=recipe.id, recipe_name="Reis")
    )
    await db_session.commit()

    second = await db_session.scalar(select(PlannedRecipe))
    assert second is not None
    assert second.id != first_id


async def test_the_same_recipe_is_planned_only_once_per_day(db_session, recipe):
    from sqlalchemy.exc import IntegrityError

    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry")
    )
    await db_session.commit()

    db_session.add(
        PlannedRecipe(date=date(2026, 12, 24), recipe_id=recipe.id, recipe_name="Curry")
    )
    with pytest.raises(IntegrityError):
        await db_session.commit()