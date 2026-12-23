"""The login log (design D11): the `uvicorn.error` logger, without secrets."""

import logging
from datetime import timedelta

import pytest
from _pytest.logging import LogCaptureFixture

from app.api.deps import get_now
from app.auth.passwords import hash_password
from app.auth.throttle import ADDRESS_MAX_FAILURES
from app.auth.sessions import SESSION_COOKIE_NAME
from app.main import app
from app.models import User

pytestmark = pytest.mark.anyio

PASSWORD = "test-only-password-1"


@pytest.fixture
def log_records(caplog: LogCaptureFixture):
    """Capture the `uvicorn.error` logger, the one that reaches the container log."""
    logger = logging.getLogger("uvicorn.error")
    old_propagate = logger.propagate
    logger.propagate = True
    with caplog.at_level(logging.INFO, logger="uvicorn.error"):
        yield caplog
    logger.propagate = old_propagate


@pytest.fixture
def clock():
    from datetime import datetime

    box = {"now": datetime(2026, 1, 1, 12, 0, 0)}
    app.dependency_overrides[get_now] = lambda: box["now"]
    yield box
    app.dependency_overrides.pop(get_now, None)


@pytest.fixture
def fresh_throttle():
    from app.auth import throttle as throttle_module

    throttle_module.throttle.reset()
    yield
    throttle_module.throttle.reset()


async def test_successful_and_failed_login_are_logged(client, db_session, log_records, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()

    client.post("/api/auth/login", json={"username": "anna", "password": "wrong-password-1"})
    response = client.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})
    token = response.cookies[SESSION_COOKIE_NAME]

    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    infos = [record.getMessage() for record in log_records.records if record.levelno == logging.INFO]
    assert len(warnings) == 1 and "Anna" in warnings[0]
    assert len(infos) == 1 and "Anna" in infos[0]
    # No secret in the log (design D11).
    assert PASSWORD not in log_records.text
    assert "wrong-password-1" not in log_records.text
    assert token not in log_records.text


async def test_unknown_username_is_logged_without_the_entered_value(client, log_records, clock, fresh_throttle):
    response = client.post(
        "/api/auth/login", json={"username": "ghost-name", "password": PASSWORD}
    )

    assert response.status_code == 401
    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    assert len(warnings) == 1
    assert "unknown" in warnings[0].lower()
    assert "ghost-name" not in log_records.text
    assert PASSWORD not in log_records.text


async def test_start_of_a_wait_is_logged_once(client, db_session, log_records, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()
    body = {"username": "anna", "password": "wrong-password-1"}

    for _ in range(5):
        client.post("/api/auth/login", json=body)
    for _ in range(3):  # rejected with 429, and none of them logged
        rejected = client.post("/api/auth/login", json=body)
        assert rejected.status_code == 429

    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    failures = [message for message in warnings if "unknown" not in message.lower() and "wait" not in message.lower()]
    waits = [message for message in warnings if "wait" in message.lower()]
    assert len(failures) == 5
    assert len(waits) == 1
    assert "Anna" in waits[0]


async def test_every_start_of_a_wait_is_logged(client, db_session, log_records, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()
    body = {"username": "anna", "password": "wrong-password-1"}

    for _ in range(5):
        client.post("/api/auth/login", json=body)
    clock["now"] += timedelta(seconds=30)  # the wait is over; the 6th failure starts a new one
    client.post("/api/auth/login", json=body)
    clock["now"] += timedelta(seconds=30)  # and again for the 7th failure
    client.post("/api/auth/login", json=body)

    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    waits = [message for message in warnings if "wait" in message.lower()]
    assert len(waits) == 3
    assert all("Anna" in message for message in waits)


async def test_wait_for_an_unknown_username_is_logged_without_the_entered_name(client, log_records, clock, fresh_throttle):
    body = {"username": "ghost-name", "password": PASSWORD}
    for _ in range(5):
        client.post("/api/auth/login", json=body)

    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    waits = [message for message in warnings if "wait" in message.lower()]
    assert len(waits) == 1
    # The entered name never reaches the log (design D11).
    assert "ghost-name" not in log_records.text
    assert PASSWORD not in log_records.text


async def test_start_of_the_address_limit_is_logged_once(client, db_session, log_records, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()

    for index in range(ADDRESS_MAX_FAILURES):
        client.post("/api/auth/login", json={"username": f"user{index}", "password": "wrong-password-1"})
    for _ in range(3):  # rejected with 429, and none of them logged
        rejected = client.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})
        assert rejected.status_code == 429

    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    address_waits = [message for message in warnings if "address" in message.lower()]
    assert len(address_waits) == 1
    # No entered username or password reaches the log (design D11).
    for entered in [PASSWORD, "wrong-password-1", "anna"] + [
        f"user{index}" for index in range(ADDRESS_MAX_FAILURES)
    ]:
        assert entered not in log_records.text


async def test_the_20th_overlong_login_starts_the_address_limit_and_is_logged(client, log_records, clock, fresh_throttle):
    long_username = "x" * 51
    long_password = "y" * 129
    for _ in range(ADDRESS_MAX_FAILURES):
        response = client.post(
            "/api/auth/login", json={"username": long_username, "password": long_password}
        )
        assert response.status_code == 401

    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    address_waits = [message for message in warnings if "address" in message.lower()]
    assert len(address_waits) == 1
    # The entered values never reach the log (design D11).
    assert long_username not in log_records.text
    assert long_password not in log_records.text


async def test_overlong_login_is_logged_without_the_entered_value(client, log_records, clock, fresh_throttle):
    long_username = "x" * 51
    long_password = "y" * 129
    response = client.post(
        "/api/auth/login", json={"username": long_username, "password": long_password}
    )

    assert response.status_code == 401
    warnings = [record.getMessage() for record in log_records.records if record.levelno == logging.WARNING]
    assert len(warnings) == 1
    assert long_username not in log_records.text
    assert long_password not in log_records.text