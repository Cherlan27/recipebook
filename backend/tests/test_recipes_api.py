from collections.abc import Callable
from datetime import datetime

import pytest
from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Recipe, Tag

pytestmark = pytest.mark.anyio


async def test_list_of_empty_database_is_an_empty_envelope(client):
    response = client.get("/api/recipes")

    assert response.status_code == 200
    assert response.json() == {"items": [], "total": 0}


async def test_list_is_sorted_by_number(client, db_session):
    db_session.add_all(
        [Recipe(nr=12, name="Twelve"), Recipe(nr=3, name="Three"), Recipe(nr=7, name="Seven")]
    )
    await db_session.commit()

    response = client.get("/api/recipes")

    assert response.status_code == 200
    body = response.json()
    assert [entry["nr"] for entry in body["items"]] == [3, 7, 12]
    assert body["total"] == 3


async def test_list_entries_carry_the_overview_fields(client, db_session):
    db_session.add(
        Recipe(
            nr=5,
            name="Pasta",
            effort=2,
            time_minutes=25,
            servings=4,
            kids_favorite=7,
            ingredients="200 g Pasta",
            steps="Boil",
            tags=[Tag(name="Quick"), Tag(name="Pasta")],
        )
    )
    await db_session.commit()

    body = client.get("/api/recipes").json()
    [entry] = body["items"]

    assert entry == {
        "id": entry["id"],
        "nr": 5,
        "name": "Pasta",
        "effort": 2,
        "time_minutes": 25,
        "kids_favorite": 7,
        "tags": ["Pasta", "Quick"],
        "photo": None,
        "meal_prep": False,
    }
    assert "kid_friendly" not in entry


async def test_list_entry_with_rating_zero_is_not_null(client, db_session):
    db_session.add(Recipe(nr=1, name="Liver", kids_favorite=0))
    await db_session.commit()

    [entry] = client.get("/api/recipes").json()["items"]

    assert entry["kids_favorite"] == 0


async def test_list_entry_of_recipe_with_only_required_fields(client, db_session):
    db_session.add(Recipe(nr=1, name="Bread"))
    await db_session.commit()

    [entry] = client.get("/api/recipes").json()["items"]

    assert entry["effort"] is None
    assert entry["time_minutes"] is None
    assert entry["kids_favorite"] is None
    assert entry["tags"] == []


async def test_total_counts_all_recipes_while_filtering(client, db_session):
    main = Tag(name="main")
    db_session.add_all(
        [
            Recipe(nr=nr, name=f"R{nr}", tags=[main] if nr < 4 else [])
            for nr in range(1, 8)
        ]
    )
    await db_session.commit()

    body = client.get("/api/recipes", params={"tags": "main"}).json()

    assert [entry["nr"] for entry in body["items"]] == [1, 2, 3]
    assert body["total"] == 7


async def test_search_ignores_case_for_umlauts(client, db_session):
    db_session.add_all([Recipe(nr=1, name="K\u00e4sesp\u00e4tzle"), Recipe(nr=2, name="Lentil soup")])
    await db_session.commit()

    body = client.get("/api/recipes", params={"q": "K\u00c4SE"}).json()

    assert [entry["name"] for entry in body["items"]] == ["K\u00e4sesp\u00e4tzle"]


async def test_search_words_match_in_any_order(client, db_session):
    db_session.add_all(
        [
            Recipe(nr=1, name="Linsen Suppe"),
            Recipe(nr=2, name="Linsensalat"),
            Recipe(nr=3, name="Tomatensuppe"),
        ]
    )
    await db_session.commit()

    body = client.get("/api/recipes", params={"q": "suppe  linsen"}).json()

    assert [entry["name"] for entry in body["items"]] == ["Linsen Suppe"]


async def test_search_decomposed_input_matches(client, db_session):
    # Stored composed, searched decomposed (macOS input, copy-paste).
    db_session.add(Recipe(nr=1, name="K\u00e4sesp\u00e4tzle"))
    await db_session.commit()

    body = client.get("/api/recipes", params={"q": "ka\u0308se"}).json()

    assert [entry["name"] for entry in body["items"]] == ["K\u00e4sesp\u00e4tzle"]


async def test_search_wildcards_are_literal(client, db_session):
    db_session.add_all(
        [
            Recipe(nr=1, name="100% rye bread"),
            Recipe(nr=2, name="Rye bread"),
            Recipe(nr=3, name="Flat white"),
        ]
    )
    await db_session.commit()

    percent = client.get("/api/recipes", params={"q": "%"}).json()
    underscore = client.get("/api/recipes", params={"q": "_"}).json()

    assert [entry["name"] for entry in percent["items"]] == ["100% rye bread"]
    assert underscore["items"] == []


async def test_blank_search_does_not_filter(client, db_session):
    db_session.add_all([Recipe(nr=nr, name=f"R{nr}") for nr in (1, 2, 3)])
    await db_session.commit()

    body = client.get("/api/recipes", params={"q": "   "}).json()

    assert [entry["nr"] for entry in body["items"]] == [1, 2, 3]
    assert body["total"] == 3


async def test_all_chosen_tags_are_required(client, db_session):
    main, pasta = Tag(name="main"), Tag(name="pasta")
    db_session.add_all(
        [
            Recipe(nr=1, name="A", tags=[main, pasta]),
            Recipe(nr=2, name="B", tags=[main]),
        ]
    )
    await db_session.commit()

    body = client.get("/api/recipes", params=[("tags", "main"), ("tags", "pasta")]).json()

    assert [entry["name"] for entry in body["items"]] == ["A"]


async def test_tag_filter_ignores_case_and_whitespace(client, db_session):
    db_session.add(Recipe(nr=1, name="A", tags=[Tag(name="Pasta")]))
    await db_session.commit()

    body = client.get("/api/recipes", params={"tags": " pasta "}).json()

    assert [entry["name"] for entry in body["items"]] == ["A"]


async def test_unknown_tag_matches_no_recipe(client, db_session):
    db_session.add_all([Recipe(nr=1, name="A"), Recipe(nr=2, name="B")])
    await db_session.commit()

    body = client.get("/api/recipes", params={"tags": "nothing"}).json()

    assert body["items"] == []
    assert body["total"] == 2


async def test_time_range_filter(client, db_session):
    db_session.add_all(
        [
            Recipe(nr=1, name="A", time_minutes=10),
            Recipe(nr=2, name="B", time_minutes=30),
            Recipe(nr=3, name="C", time_minutes=75),
            Recipe(nr=4, name="D"),
        ]
    )
    await db_session.commit()

    body = client.get("/api/recipes", params={"time": "15-60"}).json()

    assert [entry["name"] for entry in body["items"]] == ["B"]


async def test_time_range_with_open_upper_bound(client, db_session):
    db_session.add_all(
        [
            Recipe(nr=1, name="A", time_minutes=60),
            Recipe(nr=2, name="B", time_minutes=90),
            Recipe(nr=3, name="C", time_minutes=240),
        ]
    )
    await db_session.commit()

    body = client.get("/api/recipes", params={"time": "90-"}).json()

    assert [entry["name"] for entry in body["items"]] == ["B", "C"]


async def test_effort_and_kids_ranges(client, db_session):
    db_session.add_all(
        [
            Recipe(nr=1, name="A", effort=1, kids_favorite=9),
            Recipe(nr=2, name="B", effort=2, kids_favorite=5),
            Recipe(nr=3, name="C", effort=3, kids_favorite=8),
            Recipe(nr=4, name="D", kids_favorite=9),
        ]
    )
    await db_session.commit()

    body = client.get(
        "/api/recipes", params={"effort": "1-2", "kids": "8-10"}
    ).json()

    assert [entry["name"] for entry in body["items"]] == ["A"]


async def test_without_a_range_empty_values_stay(client, db_session):
    db_session.add(Recipe(nr=1, name="Plain"))
    await db_session.commit()

    body = client.get("/api/recipes").json()

    assert [entry["name"] for entry in body["items"]] == ["Plain"]


async def test_search_tags_and_ranges_combine(client, db_session):
    main = Tag(name="main")
    db_session.add_all(
        [
            Recipe(nr=1, name="Pasta bake", tags=[main], time_minutes=45),
            Recipe(nr=2, name="Pasta salad", tags=[main], time_minutes=90),
            Recipe(nr=3, name="Soup", tags=[main], time_minutes=30),
        ]
    )
    await db_session.commit()

    body = client.get(
        "/api/recipes", params={"q": "pasta", "tags": "main", "time": "0-60"}
    ).json()

    assert [entry["name"] for entry in body["items"]] == ["Pasta bake"]


def named_query_params(response) -> list[str]:
    """The query parameter names a 422 detail lists."""
    assert response.status_code == 422
    return [str(error["loc"][-1]) for error in response.json()["detail"]]


async def test_reversed_range_is_422_and_names_the_parameter(client):
    response = client.get("/api/recipes", params={"time": "60-15"})

    assert "time" in named_query_params(response)


async def test_bound_outside_the_fields_range_is_422(client):
    response = client.get("/api/recipes", params={"effort": "0-9"})

    assert "effort" in named_query_params(response)


async def test_range_that_is_not_a_number_is_422(client):
    response = client.get("/api/recipes", params={"kids": "five-10"})

    assert "kids" in named_query_params(response)


async def test_lower_bound_above_sqlite_integer_range_is_422(client):
    # R7: a bound too large for SQLite INTEGER must answer 422, not raise OverflowError.
    response = client.get("/api/recipes", params={"time": "99999999999999999999-"})

    assert "time" in named_query_params(response)


async def test_upper_bound_above_sqlite_integer_range_is_422(client):
    response = client.get("/api/recipes", params={"time": "0-99999999999999999999"})

    assert "time" in named_query_params(response)


async def test_detail_with_all_fields(client, db_session):
    recipe = Recipe(
        nr=5,
        name="Pasta",
        effort=2,
        time_minutes=25,
        servings=4,
        kids_favorite=8,
        ingredients="200 g Pasta\n1 Onion",
        steps="Boil water\nCook pasta",
        tags=[Tag(name="Quick"), Tag(name="Pasta")],
    )
    db_session.add(recipe)
    await db_session.commit()

    response = client.get(f"/api/recipes/{recipe.id}")

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == recipe.id
    assert body["nr"] == 5
    assert body["name"] == "Pasta"
    assert body["effort"] == 2
    assert body["time_minutes"] == 25
    assert body["servings"] == 4
    assert body["kids_favorite"] == 8
    assert "kid_friendly" not in body
    assert body["ingredients"] == "200 g Pasta\n1 Onion"
    assert body["steps"] == "Boil water\nCook pasta"
    assert body["tags"] == ["Pasta", "Quick"]
    assert body["created_at"] == recipe.created_at.isoformat()
    assert body["updated_at"] == recipe.updated_at.isoformat()


async def test_detail_of_unknown_id_is_404(client):
    response = client.get("/api/recipes/999")

    assert response.status_code == 404


async def test_create_recipe_with_all_fields(client):
    response = client.post(
        "/api/recipes",
        json={
            "nr": 12,
            "name": " Pasta ",
            "effort": 2,
            "time_minutes": 25,
            "servings": 4,
            "kids_favorite": 7,
            "ingredients": "200 g Pasta",
            "steps": "Boil",
            "tags": ["Quick"],
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["id"] == 1
    assert body["name"] == "Pasta"
    assert body["nr"] == 12
    assert body["effort"] == 2
    assert body["time_minutes"] == 25
    assert body["servings"] == 4
    assert body["kids_favorite"] == 7
    assert body["ingredients"] == "200 g Pasta"
    assert body["steps"] == "Boil"
    assert body["tags"] == ["Quick"]

    fetched = client.get(f"/api/recipes/{body['id']}")
    assert fetched.status_code == 200
    assert fetched.json() == body


async def test_create_recipe_with_only_required_fields(client):
    response = client.post("/api/recipes", json={"nr": 3, "name": "Soup"})

    assert response.status_code == 201
    body = response.json()
    assert body["nr"] == 3
    assert body["name"] == "Soup"
    assert body["effort"] is None
    assert body["time_minutes"] is None
    assert body["servings"] is None
    assert body["kids_favorite"] is None
    assert body["ingredients"] is None
    assert body["steps"] is None
    assert body["tags"] == []
    assert body["meal_prep"] is False


async def test_create_reuses_existing_tag_ignoring_case(client, db_session):
    db_session.add(Recipe(nr=1, name="Old", tags=[Tag(name="Quick")]))
    await db_session.commit()

    response = client.post(
        "/api/recipes", json={"nr": 2, "name": "New", "tags": ["quick", " Oven ", "", "OVEN"]}
    )

    assert response.status_code == 201
    assert response.json()["tags"] == ["Oven", "Quick"]
    tags = (await db_session.scalars(select(Tag))).all()
    assert sorted(tag.name for tag in tags) == ["Oven", "Quick"]

async def invalid_field_names(response) -> dict[str, str]:
    """Map field name to its message from a FastAPI 422 detail."""
    assert response.status_code == 422
    messages: dict[str, str] = {}
    for error in response.json()["detail"]:
        messages[".".join(str(part) for part in error["loc"][1:])] = error["msg"]
        assert error["msg"]
    return messages


async def test_create_with_several_invalid_fields_is_422(client, db_session):
    response = client.post(
        "/api/recipes",
        json={"nr": 0, "name": "   ", "effort": 4, "kids_favorite": 11},
    )

    messages = await invalid_field_names(response)
    assert set(messages) >= {"nr", "name", "effort", "kids_favorite"}
    assert (await db_session.scalars(select(Recipe))).all() == []


async def test_create_with_negative_numbers_is_422(client, db_session):
    response = client.post(
        "/api/recipes", json={"nr": 1, "name": "Soup", "time_minutes": -5, "servings": -1}
    )

    messages = await invalid_field_names(response)
    assert set(messages) >= {"time_minutes", "servings"}
    assert (await db_session.scalars(select(Recipe))).all() == []


async def test_create_without_required_fields_is_422(client):
    response = client.post("/api/recipes", json={})

    messages = await invalid_field_names(response)
    assert set(messages) >= {"nr", "name"}


async def test_create_with_non_string_tag_is_422(client):
    response = client.post("/api/recipes", json={"nr": 1, "name": "Soup", "tags": [5]})

    messages = await invalid_field_names(response)
    assert any(key.startswith("tags") for key in messages)

async def test_create_with_taken_number_is_409(client, db_session):
    db_session.add(Recipe(nr=12, name="Pasta"))
    await db_session.commit()

    response = client.post("/api/recipes", json={"nr": 12, "name": "New"})

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["recipe"] == {"id": 1, "name": "Pasta"}
    assert "12" in detail["message"]
    recipes = (await db_session.scalars(select(Recipe))).all()
    assert [recipe.nr for recipe in recipes] == [12]

async def test_put_replaces_the_recipe(client, db_session):
    old_time = datetime(2020, 1, 1)
    recipe = Recipe(
        nr=5, name="Pasta", effort=2, tags=[Tag(name="Quick")],
        created_at=old_time, updated_at=old_time,
    )
    db_session.add(recipe)
    await db_session.commit()
    recipe_id = recipe.id

    response = client.put(
        f"/api/recipes/{recipe_id}",
        json={"nr": 6, "name": "Pasta al forno", "tags": ["Oven"]},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["nr"] == 6
    assert body["name"] == "Pasta al forno"
    assert body["effort"] is None
    assert body["time_minutes"] is None
    assert body["servings"] is None
    assert body["kids_favorite"] is None
    assert body["ingredients"] is None
    assert body["steps"] is None
    assert body["tags"] == ["Oven"]

    db_session.expire_all()
    stored = await db_session.get(Recipe, recipe_id)
    assert stored.created_at == old_time
    assert stored.updated_at != old_time


async def test_put_unknown_recipe_is_404(client):
    response = client.put("/api/recipes/999", json={"nr": 1, "name": "Soup"})

    assert response.status_code == 404

async def test_put_with_its_own_number_is_200(client, db_session):
    db_session.add(Recipe(nr=12, name="Pasta"))
    await db_session.commit()

    response = client.put("/api/recipes/1", json={"nr": 12, "name": "Pasta al forno"})

    assert response.status_code == 200
    assert response.json()["name"] == "Pasta al forno"


async def test_put_with_another_recipes_number_is_409(client, db_session):
    db_session.add_all([Recipe(nr=12, name="Pasta"), Recipe(nr=13, name="Soup")])
    await db_session.commit()

    response = client.put("/api/recipes/1", json={"nr": 13, "name": "Pasta"})

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["recipe"] == {"id": 2, "name": "Soup"}
    assert "13" in detail["message"]

async def test_put_removes_the_tag_no_recipe_carries(client, db_session):
    db_session.add(Recipe(nr=1, name="Dish", tags=[Tag(name="Quick")]))
    await db_session.commit()

    response = client.put("/api/recipes/1", json={"nr": 1, "name": "Dish", "tags": []})

    assert response.status_code == 200
    assert response.json()["tags"] == []
    assert (await db_session.scalars(select(Tag))).all() == []

async def test_delete_recipe(client, db_session):
    db_session.add(Recipe(nr=1, name="Dish", tags=[Tag(name="Quick")]))
    await db_session.commit()

    response = client.delete("/api/recipes/1")

    assert response.status_code == 204
    assert client.get("/api/recipes/1").status_code == 404


async def test_delete_unknown_recipe_is_404(client):
    response = client.delete("/api/recipes/999")

    assert response.status_code == 404


async def test_delete_removes_only_tags_no_recipe_carries(client, db_session):
    soup = Tag(name="Soup")
    db_session.add_all(
        [
            Recipe(nr=1, name="A", tags=[soup, Tag(name="Quick")]),
            Recipe(nr=2, name="B", tags=[soup]),
        ]
    )
    await db_session.commit()

    response = client.delete("/api/recipes/1")

    assert response.status_code == 204
    tags = (await db_session.scalars(select(Tag))).all()
    assert [tag.name for tag in tags] == ["Soup"]
    db_session.expire_all()
    recipe_b = await db_session.scalar(select(Recipe).where(Recipe.nr == 2))
    assert [tag.name for tag in recipe_b.tags] == ["Soup"]


def _selects_model(statement, model) -> bool:
    """True when `statement` is a SELECT whose entity is `model`."""
    return isinstance(statement, Select) and any(
        description.get("entity") is model
        for description in statement.column_descriptions
    )


def _patch_scalar(monkeypatch, is_missed: Callable[[object], bool]) -> None:
    """Make `AsyncSession.scalar` answer `None` for statements `is_missed` accepts.

    Used to simulate a race deterministically: the pre-check of a route misses a row
    that exists in the database, no threads or sleeps needed.
    """
    real_scalar = AsyncSession.scalar

    async def scalar(self, statement, *args, **kwargs):
        if is_missed(statement):
            return None
        return await real_scalar(self, statement, *args, **kwargs)

    monkeypatch.setattr(AsyncSession, "scalar", scalar)


@pytest.fixture
def miss_first_recipe_select(monkeypatch):
    """The first SELECT of a Recipe in the request misses; later ones see the truth."""
    missed = False

    def is_missed(statement) -> bool:
        nonlocal missed
        if not missed and _selects_model(statement, Recipe):
            missed = True
            return True
        return False

    _patch_scalar(monkeypatch, is_missed)


@pytest.fixture
def miss_every_recipe_select(monkeypatch):
    """Every SELECT of a Recipe in the request misses: no recipe holds the number."""
    _patch_scalar(monkeypatch, lambda statement: _selects_model(statement, Recipe))


@pytest.fixture
def miss_every_tag_select(monkeypatch):
    """Every SELECT of a Tag in the request misses, even when the tag exists."""
    _patch_scalar(monkeypatch, lambda statement: _selects_model(statement, Tag))


async def test_post_whose_number_check_missed_the_race_is_409(
    client, db_session, miss_first_recipe_select
):
    db_session.add(Recipe(nr=12, name="Pasta"))
    await db_session.commit()

    response = client.post("/api/recipes", json={"nr": 12, "name": "New"})

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["recipe"] == {"id": 1, "name": "Pasta"}
    assert "12" in detail["message"]
    recipes = (await db_session.scalars(select(Recipe))).all()
    assert [recipe.nr for recipe in recipes] == [12]


async def test_put_whose_number_check_missed_the_race_is_409(
    client, db_session, miss_first_recipe_select
):
    db_session.add_all([Recipe(nr=12, name="Pasta"), Recipe(nr=13, name="Soup")])
    await db_session.commit()

    response = client.put("/api/recipes/1", json={"nr": 13, "name": "Pasta"})

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["recipe"] == {"id": 2, "name": "Soup"}
    assert "13" in detail["message"]


async def test_number_race_whose_holder_is_gone_is_409_without_recipe(
    client, db_session, miss_every_recipe_select
):
    db_session.add(Recipe(nr=12, name="Pasta"))
    await db_session.commit()

    response = client.post("/api/recipes", json={"nr": 12, "name": "New"})

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert "recipe" not in detail
    assert "12" in detail["message"]


async def test_tag_created_by_a_concurrent_write_is_reused(
    client, db_session, miss_every_tag_select
):
    db_session.add(Tag(name="Quick"))
    await db_session.commit()

    response = client.post("/api/recipes", json={"nr": 1, "name": "Soup", "tags": ["quick"]})

    assert response.status_code == 201
    assert response.json()["tags"] == ["Quick"]
    tags = (await db_session.scalars(select(Tag))).all()
    assert [tag.name for tag in tags] == ["Quick"]








# --- The source of a recipe (#44) ---

SOURCE_ERROR = "This is not a web address. Enter only the address, for example www.example.com/soup."


def source_errors(response) -> list[tuple[str, str]]:
    """The (field, message) pairs a 422 detail lists."""
    assert response.status_code == 422
    return [(str(error["loc"][-1]), error["msg"]) for error in response.json()["detail"]]


@pytest.mark.parametrize(
    "value",
    [
        # Scenario "Other text is rejected" (recipe-api spec)
        "Omas Kochbuch, Seite 12",
        "Kochbuch",
        "S.12",
        "Soup https://www.example.com/soup",
        "https://",
        "https://localhost/soup",
        "https://example.com:99999/soup",
    ],
)
async def test_create_refuses_text_that_is_no_web_address(client, db_session, value):
    response = client.post("/api/recipes", json={"nr": 1, "name": "Soup", "source_url": value})

    assert source_errors(response) == [("source_url", SOURCE_ERROR)]
    assert await db_session.scalar(select(func.count()).select_from(Recipe)) == 0


@pytest.mark.parametrize(
    "value",
    [
        # Scenario "Unsafe addresses are rejected" (recipe-api spec)
        "javascript:alert(1)",
        "JavaScript://example.com/%0aalert(1)",
        "data:text/html,<b>x</b>",
        "mailto:anna@example.com",
        "ftp://example.com/soup",
        "https://example.com@evil.example",
        "https://example.com\\@evil.example",
    ],
)
async def test_create_refuses_unsafe_addresses(client, db_session, value):
    response = client.post("/api/recipes", json={"nr": 1, "name": "Soup", "source_url": value})

    assert source_errors(response) == [("source_url", SOURCE_ERROR)]
    assert await db_session.scalar(select(func.count()).select_from(Recipe)) == 0


async def test_recipe_with_a_source_is_created(client):
    # Scenario "Recipe with a source is created" (recipe-api spec).
    response = client.post(
        "/api/recipes",
        json={"nr": 1, "name": "Soup", "source_url": "https://www.example.com/soup?id=7#steps"},
    )

    assert response.status_code == 201
    assert response.json()["source_url"] == "https://www.example.com/soup?id=7#steps"
    fetched = client.get(f"/api/recipes/{response.json()['id']}")
    assert fetched.json()["source_url"] == "https://www.example.com/soup?id=7#steps"
    [entry] = client.get("/api/recipes").json()["items"]
    assert "source_url" not in entry


@pytest.mark.parametrize(
    ("value", "stored"),
    [
        # Scenario "Missing scheme is added" (recipe-api spec)
        (" www.example.com/soup ", "https://www.example.com/soup"),
        ("example.com", "https://example.com"),
        ("example.com:8443/soup", "https://example.com:8443/soup"),
    ],
)
async def test_create_adds_the_missing_scheme(client, value, stored):
    response = client.post("/api/recipes", json={"nr": 1, "name": "Soup", "source_url": value})

    assert response.status_code == 201
    assert response.json()["source_url"] == stored


@pytest.mark.parametrize(
    "value",
    [
        # Scenario "Complete addresses stay as they are" (recipe-api spec)
        "http://192.168.1.5:8080/soup",
        "HTTPS://Example.com/Soup",
        "https://k\u00e4se.example.de/rezept",
    ],
)
async def test_create_keeps_complete_addresses(client, value):
    response = client.post("/api/recipes", json={"nr": 1, "name": "Soup", "source_url": value})

    assert response.status_code == 201
    assert response.json()["source_url"] == value


@pytest.mark.parametrize("value", [None, "  ", "MISSING"])
async def test_source_is_removed(client, value):
    # Scenario "Source is removed" (recipe-api spec): three recipes with a source,
    # replaced with null, whitespace, and without the key.
    first = client.post(
        "/api/recipes", json={"nr": 1, "name": "Soup", "source_url": "https://www.example.com/soup"}
    ).json()["id"]
    second = client.post(
        "/api/recipes", json={"nr": 2, "name": "Curry", "source_url": "https://www.example.com/c"}
    ).json()["id"]
    third = client.post(
        "/api/recipes", json={"nr": 3, "name": "Bread", "source_url": "example.net"}
    ).json()["id"]

    def replace_body(nr: int, name: str) -> dict:
        body = {"nr": nr, "name": name, "source_url": value}
        if value == "MISSING":
            body.pop("source_url")  # the replace then carries no source_url key
        return body

    answers = [
        client.put(f"/api/recipes/{recipe_id}", json=replace_body(nr, name))
        for recipe_id, nr, name in ((first, 1, "Soup"), (second, 2, "Curry"), (third, 3, "Bread"))
    ]

    assert [answer.status_code for answer in answers] == [200, 200, 200]
    assert [answer.json()["source_url"] for answer in answers] == [None, None, None]


async def test_rejected_replace_keeps_the_stored_source(client):
    # Scenario "Rejected replace keeps the stored source" (recipe-api spec).
    recipe_id = client.post(
        "/api/recipes", json={"nr": 1, "name": "Soup", "source_url": "https://www.example.com/soup"}
    ).json()["id"]

    response = client.put(
        f"/api/recipes/{recipe_id}", json={"nr": 1, "name": "New name", "source_url": "Kochbuch"}
    )

    assert source_errors(response) == [("source_url", SOURCE_ERROR)]
    body = client.get(f"/api/recipes/{recipe_id}").json()
    assert body["name"] == "Soup"
    assert body["source_url"] == "https://www.example.com/soup"


async def test_recipe_for_meal_prep_is_created(client):
    # Scenario "Recipe for meal prep is created" (recipe-api spec).
    response = client.post(
        "/api/recipes",
        json={"nr": 1, "name": "Lasagne", "meal_prep": True},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["meal_prep"] is True
    assert client.get(f"/api/recipes/{body['id']}").json()["meal_prep"] is True
    [entry] = client.get("/api/recipes").json()["items"]
    assert entry["meal_prep"] is True


async def test_meal_prep_is_switched_off_by_a_replace(client):
    # Scenario "Meal prep is switched off by a replace" (recipe-api spec).
    first = client.post(
        "/api/recipes", json={"nr": 1, "name": "Soup", "meal_prep": True}
    ).json()["id"]
    second = client.post(
        "/api/recipes", json={"nr": 2, "name": "Curry", "meal_prep": True}
    ).json()["id"]

    off = client.put(f"/api/recipes/{first}", json={"nr": 1, "name": "Soup", "meal_prep": False})
    without = client.put(f"/api/recipes/{second}", json={"nr": 2, "name": "Curry"})

    assert off.status_code == 200 and off.json()["meal_prep"] is False
    assert without.status_code == 200 and without.json()["meal_prep"] is False


@pytest.mark.parametrize("value", ["yes", "true", 1, None])
async def test_create_refuses_values_that_are_no_boolean(client, db_session, value):
    # Scenario "Other values are rejected" (recipe-api spec).
    response = client.post(
        "/api/recipes", json={"nr": 1, "name": "Soup", "meal_prep": value}
    )

    assert named_query_params(response) == ["meal_prep"]
    assert await db_session.scalar(select(func.count()).select_from(Recipe)) == 0


async def test_only_recipes_for_meal_prep(client, db_session):
    # Scenario "Only recipes for meal prep" (recipe-api spec).
    db_session.add_all(
        [
            Recipe(nr=1, name="Soup", meal_prep=True),
            Recipe(nr=2, name="Curry", meal_prep=True),
            Recipe(nr=3, name="Bread"),
        ]
    )
    await db_session.commit()

    body = client.get("/api/recipes", params={"meal_prep": "true"}).json()

    assert [entry["nr"] for entry in body["items"]] == [1, 2]
    assert body["total"] == 3
    assert [entry["nr"] for entry in client.get("/api/recipes").json()["items"]] == [1, 2, 3]


async def test_meal_prep_combines_with_the_other_filters(client, db_session):
    # Scenario "Meal prep combines with the other filters" (recipe-api spec):
    # recipe A and, for each filter, a recipe that differs from A only there.
    main = Tag(name="main")
    db_session.add_all(
        [
            Recipe(nr=1, name="Pasta bake", tags=[main], time_minutes=45, meal_prep=True),
            Recipe(nr=2, name="Noodle bake", tags=[main], time_minutes=45, meal_prep=True),  # name
            Recipe(nr=3, name="Pasta bake", tags=[], time_minutes=45, meal_prep=True),  # tag
            Recipe(nr=4, name="Pasta bake", tags=[main], time_minutes=90, meal_prep=True),  # time
            Recipe(nr=5, name="Pasta bake", tags=[main], time_minutes=45),  # meal prep
        ]
    )
    await db_session.commit()

    body = client.get(
        "/api/recipes",
        params={"q": "pasta", "tags": "main", "time": "0-60", "meal_prep": "true"},
    ).json()

    assert [entry["nr"] for entry in body["items"]] == [1]


@pytest.mark.parametrize("value", ["false", "1", ""])
async def test_other_filter_values_are_rejected(client, value):
    # Scenario "Other filter values are rejected" (recipe-api spec).
    response = client.get("/api/recipes", params={"meal_prep": value})

    assert named_query_params(response) == ["meal_prep"]
