"""Tests for the login, the session and the account command together (user-auth spec).

Time is set through the `clock` fixture, which overrides the `get_now` dependency
(design D3); no test sleeps or compares two clock reads.
"""

import sqlite3
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import cli
from app.api.deps import get_now
from app.auth import passwords
from app.auth.passwords import hash_password
from app.auth.sessions import SESSION_COOKIE_NAME, hash_session_token
from app.core.config import settings
from app.main import app
from app.models import Session, User

pytestmark = pytest.mark.anyio

PASSWORD = "test-only-password-1"


@pytest.fixture
def clock():
    """A settable "now" for the routes; sessions are tested around this moment."""
    box = {"now": datetime(2026, 1, 1, 12, 0, 0)}
    app.dependency_overrides[get_now] = lambda: box["now"]
    yield box
    app.dependency_overrides.pop(get_now, None)


async def create_user(db_session: AsyncSession, username: str = "Anna") -> User:
    user = User(username=username, password_hash=hash_password(PASSWORD))
    db_session.add(user)
    await db_session.commit()
    return user


def create_session(user: User, expires_at: datetime, token: str = "stored-session-token") -> Session:
    return Session(token_hash=hash_session_token(token), user_id=user.id, expires_at=expires_at)


def login(client: TestClient, username: str = "Anna", password: str = PASSWORD):
    return client.post("/api/auth/login", json={"username": username, "password": password})


def set_cookie_header(response) -> str:
    return "\n".join(response.headers.get_list("set-cookie"))


# --- Task 3.1: login and current user ------------------------------------------------


async def test_correct_login_ignores_case_and_spaces_and_sets_the_cookie(client, db_session, clock):
    await create_user(db_session)

    response = login(client, " anna ")

    assert response.status_code == 200
    assert response.json() == {"username": "Anna"}
    cookie = set_cookie_header(response)
    assert "httponly" in cookie.lower()
    assert "samesite=lax" in cookie.lower()
    assert "path=/" in cookie.lower()
    assert "max-age=2592000" in cookie.lower()  # 30 days
    assert client.get("/api/recipes").status_code == 200


async def test_secure_cookie_only_when_switched_on(client, db_session, clock, monkeypatch):
    await create_user(db_session)

    default = login(client)
    monkeypatch.setattr(settings, "session_cookie_secure", True)
    secure = login(client)

    assert "secure" not in set_cookie_header(default).lower()
    assert "secure" in set_cookie_header(secure).lower()


async def test_current_user_answers_the_username(client, db_session, clock):
    await create_user(db_session)
    login(client)

    response = client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.json() == {"username": "Anna"}


async def test_stored_secrets_are_hashes_only(client, db_session, clock, tmp_path):
    await create_user(db_session)

    response = login(client)
    token = response.cookies[SESSION_COOKIE_NAME]

    with sqlite3.connect(tmp_path / "recipes.db") as connection:
        password_hash = connection.execute(
            "SELECT password_hash FROM users WHERE username_key = 'anna'"
        ).fetchone()[0]  # the `client` fixture adds its own account
        stored = connection.execute("SELECT token_hash FROM sessions").fetchall()

    assert password_hash.startswith("$argon2id$")
    assert PASSWORD not in password_hash
    # The `client` fixture adds its own session; this login's token is stored hashed.
    assert hash_session_token(token) in [row[0] for row in stored]
    assert all(token not in row[0] for row in stored)
    assert token not in password_hash


UNAUTHENTICATED_BODY_CASES = [
    ("wrong password", "Anna", "wrong-password-but-long"),
    ("unknown username", "ghost", PASSWORD),
    ("blocked account", "Blocked", PASSWORD),
    ("overlong password", "Anna", "x" * 129),
]


async def test_every_failure_gives_the_same_401_and_no_cookie(client, db_session, clock):
    await create_user(db_session)
    blocked = User(username="Blocked", password_hash=hash_password(PASSWORD), blocked=True)
    db_session.add(blocked)
    await db_session.commit()

    bodies = set()
    for _name, username, password in UNAUTHENTICATED_BODY_CASES:
        response = login(client, username, password)

        assert response.status_code == 401, _name
        assert "set-cookie" not in {key.lower() for key in response.headers}, _name
        bodies.add(response.text)
    assert len(bodies) == 1


def post_raw_json(client: TestClient, body: bytes):
    """Sends a JSON body the client library would never build itself; a lone
    surrogate only travels as the "\\ud800" escape, like a browser sends it."""
    return client.post(
        "/api/auth/login",
        content=body,
        headers={"content-type": "application/json"},
    )


async def test_lone_surrogate_in_the_password_gives_a_normal_401(client, db_session, clock):
    await create_user(db_session, "Cleo")

    # A lone surrogate (JSON "\ud800") is no valid password value and must not
    # break the hash check with a 500 (corrections A3).
    response = post_raw_json(client, rb'{"username": "cleo", "password": "\ud800"}')

    assert response.status_code == 401


async def test_lone_surrogate_in_the_username_gives_a_normal_401(client, db_session, clock):
    await create_user(db_session, "Cleo")

    response = post_raw_json(client, rb'{"username": "\ud800", "password": "test-only-password-1"}')

    assert response.status_code == 401


async def test_unknown_username_also_costs_a_password_check(client, db_session, clock, monkeypatch):
    checked: list[str] = []
    real_verify = passwords.verify_password

    async def spy(password: str, hashed: str) -> bool:
        checked.append(hashed)
        return await real_verify(password, hashed)

    monkeypatch.setattr(passwords, "verify_password", spy)

    response = login(client, "ghost")

    assert response.status_code == 401
    assert checked == [passwords.DUMMY_HASH]


# --- Task 3.2: require_user with get_now ---------------------------------------------


async def test_unknown_session_token_is_rejected(client, db_session, clock):
    user = await create_user(db_session)
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, "a-token-nobody-stored")

    response = client.get("/api/auth/me")

    assert response.status_code == 401
    assert user.id is not None


async def test_expired_session_is_rejected(client, db_session, clock):
    user = await create_user(db_session)
    db_session.add(create_session(user, expires_at=clock["now"] - timedelta(minutes=1)))
    await db_session.commit()
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, "stored-session-token")

    response = client.get("/api/auth/me")

    assert response.status_code == 401


async def test_use_extends_the_session(client, db_session, clock):
    user = await create_user(db_session)
    # Extended 29 days ago: one day from ending.
    db_session.add(create_session(user, expires_at=clock["now"] + timedelta(days=1)))
    await db_session.commit()
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, "stored-session-token")

    first = client.get("/api/auth/me")
    assert first.status_code == 200
    assert "set-cookie" in {key.lower() for key in first.headers}

    clock["now"] += timedelta(days=29)
    second = client.get("/api/auth/me")

    assert second.status_code == 200
    assert "set-cookie" in {key.lower() for key in second.headers}


async def test_no_write_on_every_request(client, db_session, clock):
    user = await create_user(db_session)
    # Extended one hour ago: the stored end stays as it is.
    ends_at = clock["now"] + timedelta(days=30) - timedelta(hours=1)
    db_session.add(create_session(user, expires_at=ends_at))
    await db_session.commit()
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, "stored-session-token")

    response = client.get("/api/auth/me")

    assert response.status_code == 200
    assert "set-cookie" not in {key.lower() for key in response.headers}
    stored = await db_session.scalar(
        select(Session.expires_at).where(
            Session.token_hash == hash_session_token("stored-session-token")
        )
    )
    assert stored == ends_at


async def test_login_removes_expired_sessions(client, db_session, clock):
    user = await create_user(db_session)
    db_session.add(create_session(user, expires_at=clock["now"] - timedelta(days=1)))
    await db_session.commit()

    response = login(client)

    remaining = [session.token_hash for session in (await db_session.scalars(select(Session))).all()]
    # The expired session is gone; the login's new session is stored.
    assert hash_session_token("stored-session-token") not in remaining
    assert hash_session_token(response.cookies[SESSION_COOKIE_NAME]) in remaining


# --- Task 3.3: logout ----------------------------------------------------------------


async def test_token_does_not_work_after_logout(client, db_session, clock):
    await create_user(db_session)
    client.cookies.clear()  # the jar holds only this device's session from now on
    login(client)
    second_device = TestClient(app)
    assert login(second_device).status_code == 200

    logout = client.post("/api/auth/logout")

    assert logout.status_code == 204
    assert client.get("/api/auth/me").status_code == 401
    assert second_device.get("/api/auth/me").status_code == 200


# --- Task 3.4: the account command and sessions ---------------------------------------


def run_cli(monkeypatch, argv, passwords_answer):
    answers = iter(passwords_answer)
    monkeypatch.setattr(cli.getpass, "getpass", lambda prompt="Password: ": next(answers))
    return cli.main(argv)


@pytest.fixture
def cli_on_test_database(monkeypatch, tmp_path):
    """Point the account command at the database of the `client` fixture."""
    monkeypatch.setattr(settings, "database_path", tmp_path / "recipes.db")


async def test_new_password_ends_sessions(client, db_session, clock, cli_on_test_database, monkeypatch):
    await create_user(db_session)
    login(client)

    new_password = "a-new-test-password"
    assert run_cli(monkeypatch, ["set-password", "Anna"], [new_password, new_password]) == 0

    assert client.get("/api/auth/me").status_code == 401
    assert login(client, password=PASSWORD).status_code == 401
    assert login(client, password=new_password).status_code == 200


async def test_block_and_unblock(client, db_session, clock, cli_on_test_database, monkeypatch):
    await create_user(db_session)
    old_token = login(client).cookies[SESSION_COOKIE_NAME]

    assert run_cli(monkeypatch, ["block", "Anna"], []) == 0
    assert client.get("/api/auth/me").status_code == 401
    assert login(client).status_code == 401

    assert run_cli(monkeypatch, ["unblock", "Anna"], []) == 0
    assert login(client).status_code == 200
    # The session from before the block stays deleted.
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, old_token)
    assert client.get("/api/auth/me").status_code == 401


async def test_account_added_by_the_command_can_log_in(client, clock, cli_on_test_database, monkeypatch):
    password = "added-by-the-command"

    assert run_cli(monkeypatch, ["add-user", "Anna"], [password, password]) == 0

    response = login(client, "Anna", password)
    assert response.status_code == 200
    assert response.json() == {"username": "Anna"}
    assert client.get("/api/auth/me").status_code == 200