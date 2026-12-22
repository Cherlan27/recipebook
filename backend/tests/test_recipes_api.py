from datetime import datetime

import pytest
from sqlalchemy import select

from app.models import Recipe, Tag

pytestmark = pytest.mark.anyio


async def test_list_of_empty_database_is_an_empty_array(client):
    response = client.get("/api/recipes")

    assert response.status_code == 200
    assert response.json() == []


async def test_list_is_sorted_by_number(client, db_session):
    db_session.add_all(
        [Recipe(nr=12, name="Twelve"), Recipe(nr=3, name="Three"), Recipe(nr=7, name="Seven")]
    )
    await db_session.commit()

    response = client.get("/api/recipes")

    assert response.status_code == 200
    assert [entry["nr"] for entry in response.json()] == [3, 7, 12]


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

    [entry] = client.get("/api/recipes").json()

    assert entry == {
        "id": entry["id"],
        "nr": 5,
        "name": "Pasta",
        "effort": 2,
        "time_minutes": 25,
        "kids_favorite": 7,
        "tags": ["Pasta", "Quick"],
    }


async def test_list_entry_with_rating_zero_is_not_null(client, db_session):
    db_session.add(Recipe(nr=1, name="Liver", kids_favorite=0))
    await db_session.commit()

    [entry] = client.get("/api/recipes").json()

    assert entry["kids_favorite"] == 0


async def test_list_entry_of_recipe_with_only_required_fields(client, db_session):
    db_session.add(Recipe(nr=1, name="Bread"))
    await db_session.commit()

    [entry] = client.get("/api/recipes").json()

    assert entry["effort"] is None
    assert entry["time_minutes"] is None
    assert entry["kids_favorite"] is None
    assert entry["tags"] == []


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







