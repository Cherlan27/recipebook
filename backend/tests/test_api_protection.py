"""Every API route needs a session (user-auth spec, design D1)."""

import sqlite3

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.auth.sessions import SESSION_COOKIE_NAME, hash_session_token
from app.main import app, create_app
from app.models.normalize import search_key

pytestmark = pytest.mark.anyio

PUBLIC_ROUTES = {("GET", "/health"), ("POST", "/api/auth/login")}

# The walk must find these, so an empty walk cannot pass (design D1).
KNOWN_ROUTES = {
    ("GET", "/api/recipes"),
    ("POST", "/api/recipes"),
    ("GET", "/api/recipes/{recipe_id}"),
    ("PUT", "/api/recipes/{recipe_id}"),
    ("DELETE", "/api/recipes/{recipe_id}"),
    ("GET", "/api/tags"),
    ("GET", "/api/plan"),
    ("POST", "/api/plan"),
    ("DELETE", "/api/plan/{id}"),
    ("GET", "/api/recipes/{recipe_id}/planned-dates"),
    ("PUT", "/api/recipes/{recipe_id}/photo"),
    ("GET", "/api/recipes/{recipe_id}/photo"),
    ("DELETE", "/api/recipes/{recipe_id}/photo"),
    ("GET", "/api/auth/me"),
    ("POST", "/api/auth/logout"),
}


def insert_account(database_path, username: str, token: str, expires: str = "2099-01-01 00:00:00"):
    """An account and a session directly in the database, without a password login."""
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO users (username, username_key, password_hash, blocked)"
            " VALUES (?, ?, 'fixture-hash-no-login', 0)",
            (username, search_key(username)),
        )
        user_id = connection.execute("SELECT id FROM users WHERE username_key = ?", (search_key(username),)).fetchone()[0]
        connection.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (hash_session_token(token), user_id, expires),
        )
        connection.commit()


def logged_in_client(tmp_path, username: str, token: str) -> TestClient:
    insert_account(tmp_path / "recipes.db", username, token)
    client = TestClient(app)
    client.cookies.set(SESSION_COOKIE_NAME, token)
    return client


def iter_api_routes(routes):
    """Every APIRoute of the app, also inside included routers (design D1)."""
    for route in routes:
        if isinstance(route, APIRoute):
            yield route
        else:
            nested = getattr(route, "original_router", None)
            if nested is not None:
                yield from iter_api_routes(nested.routes)


async def test_request_without_a_session_gets_401(anonymous_client):
    seen: set[tuple[str, str]] = set()
    for route in iter_api_routes(app.routes):
        for method in sorted(route.methods or []):
            if method in ("HEAD", "OPTIONS"):
                continue
            if (method, route.path) in PUBLIC_ROUTES:
                continue
            seen.add((method, route.path))
            response = anonymous_client.request(method, route.path.replace("{recipe_id}", "1"))

            assert response.status_code == 401, f"{method} {route.path} answered {response.status_code}"

    assert KNOWN_ROUTES <= seen


@pytest.fixture
async def stored_recipe(db_session):
    from app.models import Recipe

    recipe = Recipe(nr=1, name="Soup")
    db_session.add(recipe)
    await db_session.commit()
    return recipe


async def test_write_without_a_session_changes_nothing(anonymous_client, db_session, stored_recipe):
    response = anonymous_client.delete("/api/recipes/1")

    assert response.status_code == 401
    from sqlalchemy import select

    from app.models import Recipe

    assert await db_session.scalar(select(Recipe.id)) == stored_recipe.id


async def test_photo_upload_without_a_session_does_not_read_the_body(
    anonymous_client, stored_recipe, monkeypatch
):
    # Scenario "Without a session" (recipe-photo-api spec): the answer is 401
    # and the body of the upload is not read, so strangers cannot fill the
    # memory of the app with large bodies (recipe-photo design D9).
    from app.api.routes import photos as photos_module

    reads: list = []

    async def record(request):
        reads.append(request)
        raise AssertionError("the route read the body without a session")

    monkeypatch.setattr(photos_module, "_read_body", record)
    response = anonymous_client.put("/api/recipes/1/photo", content=b"x" * (15 * 1024 * 1024 + 1))

    assert response.status_code == 401
    assert reads == []


async def test_health_stays_public(anonymous_client):
    response = anonymous_client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_shared_recipe_book(client, db_session, tmp_path):
    # Account one creates a recipe; account two lists and changes it (ADR-13: one book).
    from app.models import Recipe

    db_session.add(Recipe(nr=1, name="Soup"))
    await db_session.commit()
    second = logged_in_client(tmp_path, "Second", "second-token")

    listed = second.get("/api/recipes")
    changed = second.put("/api/recipes/1", json={
        "nr": 1, "name": "Soup with bread", "effort": None, "time_minutes": None,
        "servings": None, "kids_favorite": None, "ingredients": None, "steps": None, "tags": [],
    })

    assert listed.status_code == 200
    assert changed.status_code == 200
    assert changed.json()["name"] == "Soup with bread"


# --- Task 5.2: the API documentation is off by default --------------------------------


def test_documentation_is_off_with_the_default_configuration():
    client = TestClient(create_app())

    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404, path


def test_documentation_answers_when_switched_on():
    client = TestClient(create_app(docs=True))

    assert client.get("/openapi.json").status_code == 200


def test_api_docs_setting_comes_from_the_environment(monkeypatch):
    from app.core.config import Settings

    monkeypatch.setenv("RECIPEBOOK_API_DOCS", "1")

    assert Settings(_env_file=None).api_docs is True