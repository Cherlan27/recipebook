"""The plan API (meal-plan-api spec, design D1–D3, ADR-15)."""

from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import PlannedRecipe, Recipe

pytestmark = pytest.mark.anyio


async def seed_recipe(db_session: AsyncSession, nr: int, name: str, time_minutes: int | None = 30) -> Recipe:
    recipe = Recipe(nr=nr, name=name, time_minutes=time_minutes)
    db_session.add(recipe)
    await db_session.commit()
    return recipe


async def seed_entry(db_session: AsyncSession, day: date, recipe: Recipe) -> PlannedRecipe:
    entry = PlannedRecipe(date=day, recipe_id=recipe.id, recipe_name=recipe.name)
    db_session.add(entry)
    await db_session.commit()
    return entry


def plan(client: TestClient, day: str, recipe_id: int):
    return client.post("/api/plan", json={"date": day, "recipe_id": recipe_id})


def read_plan(client: TestClient, start: str = "2026-12-01", end: str = "2026-12-31"):
    return client.get(f"/api/plan?from={start}&to={end}")


# --- Task 3.1: reading a period ----------------------------------------------------------


async def test_week_with_entries(client, db_session):
    # Scenario "Week with entries".
    lasagne = await seed_recipe(db_session, 1, "Lasagne")
    curry = await seed_recipe(db_session, 2, "Curry")
    soup = await seed_recipe(db_session, 3, "Tomatensuppe")
    pancakes = await seed_recipe(db_session, 4, "Pfannkuchen")
    await seed_entry(db_session, date(2026, 12, 21), lasagne)
    await seed_entry(db_session, date(2026, 12, 27), curry)
    await seed_entry(db_session, date(2026, 12, 27), soup)
    await seed_entry(db_session, date(2026, 12, 28), pancakes)

    answer = read_plan(client, "2026-12-21", "2026-12-27")

    assert answer.status_code == 200
    assert [item["name"] for item in answer.json()] == ["Lasagne", "Curry", "Tomatensuppe"]
    assert all(item["date"] in ("2026-12-21", "2026-12-27") for item in answer.json())


async def test_period_without_entries_answers_an_empty_list(client):
    answer = read_plan(client)

    assert answer.status_code == 200
    assert answer.json() == []


@pytest.mark.parametrize(
    "query",
    ["", "?from=2026-12-21", "?to=2026-12-27", "?from=2026-02-30&to=2026-12-27", "?from=2026-12-28&to=2026-12-21"],
)
async def test_invalid_period_answers_422(client, query):
    answer = client.get(f"/api/plan{query}")

    assert answer.status_code == 422


# --- Task 3.2: adding --------------------------------------------------------------------


async def test_several_recipes_on_one_day(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry")
    rice = await seed_recipe(db_session, 2, "Reis")

    first = plan(client, "2026-12-24", curry.id)
    second = plan(client, "2026-12-24", rice.id)

    assert first.status_code == 201
    assert second.status_code == 201
    names = [item["name"] for item in read_plan(client).json()]
    assert names == ["Curry", "Reis"]


async def test_same_recipe_twice_on_one_day_answers_the_stored_entry(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry")

    first = plan(client, "2026-12-24", curry.id)
    again = plan(client, "2026-12-24", curry.id)

    assert first.status_code == 201
    assert again.status_code == 200
    assert again.json() == first.json()
    assert len(read_plan(client).json()) == 1


async def test_past_date_is_allowed(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry")

    answer = plan(client, "2020-01-02", curry.id)

    assert answer.status_code == 201
    assert answer.json()["date"] == "2020-01-02"


async def test_unknown_recipe_answers_404_and_stores_nothing(client, db_session):
    answer = plan(client, "2026-12-24", 999)

    assert answer.status_code == 404
    assert read_plan(client).json() == []


async def test_invalid_date_answers_422_and_stores_nothing(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry")

    answer = plan(client, "2026-02-30", curry.id)

    assert answer.status_code == 422
    assert read_plan(client).json() == []


# --- Task 3.3: removing ------------------------------------------------------------------


async def test_entry_is_removed_and_the_recipe_remains(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry")
    entry = await seed_entry(db_session, date(2026, 12, 24), curry)

    answer = client.delete(f"/api/plan/{entry.id}")

    assert answer.status_code == 204
    assert read_plan(client).json() == []
    assert client.get(f"/api/recipes/{curry.id}").status_code == 200


async def test_unknown_entry_answers_404(client):
    answer = client.delete("/api/plan/999")

    assert answer.status_code == 404


# --- Task 3.4: entries follow the recipe ---------------------------------------------------


async def test_renamed_recipe_shows_the_new_name_in_its_entries(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry")
    await seed_entry(db_session, date(2026, 12, 24), curry)
    body = {
        "nr": 1, "name": "Rotes Curry", "effort": None, "time_minutes": 30,
        "servings": None, "kids_favorite": None, "ingredients": None, "steps": None, "tags": [],
    }

    renamed = client.put("/api/recipes/1", json=body)

    assert renamed.status_code == 200
    assert [item["name"] for item in read_plan(client).json()] == ["Rotes Curry"]


async def test_edited_time_shows_the_new_time_in_its_entries(client, db_session):
    # Review R4: the entry shows the current time of the recipe, not a copy.
    curry = await seed_recipe(db_session, 1, "Curry", time_minutes=40)
    await seed_entry(db_session, date(2026, 12, 24), curry)
    body = {
        "nr": 1, "name": "Curry", "effort": None, "time_minutes": 99,
        "servings": None, "kids_favorite": None, "ingredients": None, "steps": None, "tags": [],
    }

    edited = client.put("/api/recipes/1", json=body)

    assert edited.status_code == 200
    assert [item["time_minutes"] for item in read_plan(client).json()] == [99]


async def test_entry_of_a_directly_deleted_recipe_has_no_time(client, db_session):
    # Review R4 and the spec scenario "Recipe row is deleted directly in the
    # database": the entry remains with the name, without recipe and without time.
    curry = await seed_recipe(db_session, 1, "Curry", time_minutes=40)
    await seed_entry(db_session, date(2026, 12, 24), curry)

    await db_session.execute(text("DELETE FROM recipes WHERE id = 1"))
    await db_session.commit()

    items = read_plan(client).json()
    assert [(item["name"], item["recipe_id"], item["time_minutes"]) for item in items] == [
        ("Curry", None, None)
    ]


async def test_deleted_recipe_keeps_its_entries_with_name_and_no_recipe(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry", time_minutes=40)
    await seed_entry(db_session, date(2026, 12, 1), curry)
    await seed_entry(db_session, date(2026, 12, 24), curry)

    deleted = client.delete("/api/recipes/1")

    assert deleted.status_code == 204
    items = read_plan(client).json()
    assert [(item["name"], item["recipe_id"], item["time_minutes"]) for item in items] == [
        ("Curry", None, None),
        ("Curry", None, None),
    ]


# --- Task 3.5: planned dates of one recipe --------------------------------------------------


async def test_planned_dates_in_ascending_order(client, db_session):
    pasta = await seed_recipe(db_session, 1, "Lasagne")
    await seed_entry(db_session, date(2026, 12, 29), pasta)
    await seed_entry(db_session, date(2026, 12, 3), pasta)

    answer = client.get("/api/recipes/1/planned-dates")

    assert answer.status_code == 200
    assert answer.json() == ["2026-12-03", "2026-12-29"]


async def test_recipe_that_was_never_planned_answers_an_empty_list(client, db_session):
    curry = await seed_recipe(db_session, 1, "Curry")

    answer = client.get("/api/recipes/1/planned-dates")

    assert answer.status_code == 200
    assert answer.json() == []


async def test_planned_dates_of_unknown_recipe_answer_404(client):
    answer = client.get("/api/recipes/999/planned-dates")

    assert answer.status_code == 404