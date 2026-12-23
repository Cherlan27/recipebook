import sqlite3
from collections.abc import AsyncGenerator, Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.auth.sessions import SESSION_COOKIE_NAME, hash_session_token
from app.core.config import settings
from app.db.migrate import run_migrations
from app.db.session import create_engine_with_foreign_keys, get_db
from app.main import app

# The session of the `client` fixture; tests never log in with a password.
FIXTURE_TOKEN = "fixture-session-token"


@pytest.fixture(autouse=True)
def photo_upload_path(tmp_path, monkeypatch) -> None:
    """Tests never write to the real photo folder: it points into `tmp_path` (design D8)."""
    monkeypatch.setattr(settings, "upload_path", tmp_path / "photos")


@pytest.fixture(autouse=True)
def fresh_login_counters():
    """The login counters start empty in every test, so no test inherits the
    failures of another one (design D5, D6)."""
    from app.auth import throttle as throttle_module

    throttle_module.throttle.reset()
    throttle_module.address_throttle.reset()
    yield
    throttle_module.throttle.reset()
    throttle_module.address_throttle.reset()


@pytest.fixture
def client_at(db_session, tmp_path):
    """Builds a TestClient whose requests carry a set client address (design D6)."""

    def make(address: str) -> TestClient:
        app.dependency_overrides[get_db] = _override_get_db(tmp_path / "recipes.db")
        return TestClient(app, client=(address, 5555))

    yield make
    app.dependency_overrides.clear()


@pytest.fixture
async def db_session(tmp_path) -> AsyncGenerator[AsyncSession, None]:
    """A session on a temporary database built by the real migrations."""
    database_path = tmp_path / "recipes.db"
    run_migrations(database_path)
    engine = create_engine_with_foreign_keys(f"sqlite+aiosqlite:///{database_path}")
    async with async_sessionmaker(engine, expire_on_commit=False)() as session:
        yield session
    await engine.dispose()


def _override_get_db(database_path: Path):
    url = f"sqlite+aiosqlite:///{database_path}"

    async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
        engine = create_engine_with_foreign_keys(url)
        try:
            async with async_sessionmaker(engine, expire_on_commit=False)() as session:
                yield session
        finally:
            await engine.dispose()

    return override_get_db


@pytest.fixture
def anonymous_client(db_session, tmp_path) -> Generator[TestClient, None, None]:
    """A TestClient without a session cookie, for the protection tests (design D1)."""
    app.dependency_overrides[get_db] = _override_get_db(tmp_path / "recipes.db")
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def client(db_session, tmp_path) -> Generator[TestClient, None, None]:
    """A TestClient with a session: the fixture puts the account and the session
    straight into the temporary database (task 5.1). Seed recipes through
    `db_session` and commit before calling the client.
    """
    with sqlite3.connect(tmp_path / "recipes.db") as connection:
        connection.execute(
            "INSERT INTO users (username, username_key, password_hash, blocked)"
            " VALUES ('Fixture', 'fixture', 'fixture-hash-no-login', 0)"
        )
        user_id = connection.execute("SELECT id FROM users WHERE username_key = 'fixture'").fetchone()[0]
        connection.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, '2099-01-01 00:00:00')",
            (hash_session_token(FIXTURE_TOKEN), user_id),
        )
        connection.commit()

    app.dependency_overrides[get_db] = _override_get_db(tmp_path / "recipes.db")
    client = TestClient(app, cookies={SESSION_COOKIE_NAME: FIXTURE_TOKEN})
    yield client
    app.dependency_overrides.clear()