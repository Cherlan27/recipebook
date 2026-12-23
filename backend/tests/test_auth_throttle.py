"""Throttle for failed logins (design D5) as a module and in the login route."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import pytest

from app.api.deps import get_now
from app.auth import passwords
from app.auth.passwords import hash_password
from app.auth.throttle import (
    ADDRESS_MAX_FAILURES,
    ADDRESS_WINDOW_SECONDS,
    MAX_FAILURES,
    MAX_TRACKED_NAMES,
    MAX_TRACKED_ADDRESSES,
    RESET_SECONDS,
    WAIT_SECONDS,
    AddressThrottle,
    LoginThrottle,
)
from app.main import app
from app.models import User

pytestmark = pytest.mark.anyio

T0 = datetime(2026, 1, 1, 12, 0, 0)
PASSWORD = "test-only-password-1"


@pytest.fixture
def tracker():
    return LoginThrottle()


# --- The module itself ----------------------------------------------------------------


def test_sixth_attempt_has_to_wait(tracker):
    for _ in range(MAX_FAILURES):
        tracker.record_failure("anna", T0)

    assert tracker.check("anna", T0 + timedelta(seconds=10)) == WAIT_SECONDS - 10


def test_attempt_is_allowed_after_the_wait(tracker):
    for _ in range(MAX_FAILURES):
        tracker.record_failure("anna", T0)

    assert tracker.check("anna", T0 + timedelta(seconds=WAIT_SECONDS)) is None


def test_failure_after_the_wait_starts_a_new_wait(tracker):
    for _ in range(MAX_FAILURES):
        tracker.record_failure("anna", T0)

    assert tracker.check("anna", T0 + timedelta(seconds=WAIT_SECONDS)) is None
    tracker.record_failure("anna", T0 + timedelta(seconds=WAIT_SECONDS))

    assert tracker.check("anna", T0 + timedelta(seconds=WAIT_SECONDS + 1)) == WAIT_SECONDS - 1


def test_count_resets_after_15_minutes_without_a_failure(tracker):
    for _ in range(4):
        tracker.record_failure("anna", T0)
    later = T0 + timedelta(seconds=RESET_SECONDS)

    assert tracker.check("anna", later) is None  # the old failures no longer count
    tracker.record_failure("anna", later)  # this is failure 1 of a new run

    assert tracker.check("anna", later + timedelta(seconds=1)) is None


def test_record_failure_reports_every_start_of_a_wait(tracker):
    for _ in range(MAX_FAILURES - 1):
        assert tracker.record_failure("anna", T0) is False
    assert tracker.record_failure("anna", T0) is True  # the 5th failure starts the wait

    later = T0 + timedelta(seconds=WAIT_SECONDS)
    assert tracker.check("anna", later) is None
    # After the wait, the 6th failure starts a new wait and must be reported too.
    assert tracker.record_failure("anna", later) is True


def test_success_clears_the_count(tracker):
    for _ in range(MAX_FAILURES):
        tracker.record_failure("anna", T0)

    tracker.clear("anna")

    assert tracker.check("anna", T0 + timedelta(seconds=1)) is None


def test_at_most_1000_names_are_kept_and_the_oldest_goes_first(tracker):
    for _ in range(MAX_FAILURES):
        tracker.record_failure("anna", T0)
    for index in range(MAX_TRACKED_NAMES):
        tracker.record_failure(f"user{index}", T0)

    # "anna" was the oldest of 1001 names and is gone; a fresh user0 is throttled.
    assert tracker.check("anna", T0) is None
    for _ in range(MAX_FAILURES):
        tracker.record_failure("user0", T0)
    assert tracker.check("user0", T0) == WAIT_SECONDS


# --- The sliding window per client address (design D6) --------------------------------


@pytest.fixture
def address_tracker():
    return AddressThrottle()


def fill_address(tracker: AddressThrottle, address: str, count: int, now: datetime) -> None:
    for _ in range(count):
        tracker.record_failure(address, now)


def test_20_failures_from_one_address_stop_further_logins(address_tracker):
    fill_address(address_tracker, "203.0.113.5", ADDRESS_MAX_FAILURES - 1, T0)
    assert address_tracker.check("203.0.113.5", T0) is None

    assert address_tracker.record_failure("203.0.113.5", T0) is True  # the 20th failure
    assert address_tracker.check("203.0.113.5", T0) == ADDRESS_WINDOW_SECONDS
    assert (
        address_tracker.check("203.0.113.5", T0 + timedelta(seconds=10))
        == ADDRESS_WINDOW_SECONDS - 10
    )


def test_limit_ends_when_failures_are_old(address_tracker):
    # Scenario "Limit ends when failures are old": the first failure lies exactly
    # 15 minutes ago and no longer counts.
    address_tracker.record_failure("203.0.113.5", T0 - timedelta(seconds=ADDRESS_WINDOW_SECONDS))
    fill_address(address_tracker, "203.0.113.5", ADDRESS_MAX_FAILURES - 1, T0)

    assert address_tracker.check("203.0.113.5", T0) is None


def test_one_second_earlier_the_first_failure_still_counts(address_tracker):
    address_tracker.record_failure(
        "203.0.113.5", T0 - timedelta(seconds=ADDRESS_WINDOW_SECONDS - 1)
    )
    fill_address(address_tracker, "203.0.113.5", ADDRESS_MAX_FAILURES - 1, T0)

    assert address_tracker.check("203.0.113.5", T0) == 1


def test_success_takes_back_only_this_one_attempt(address_tracker):
    fill_address(address_tracker, "203.0.113.5", ADDRESS_MAX_FAILURES - 1, T0)
    address_tracker.record_failure("203.0.113.5", T0)

    address_tracker.take_back("203.0.113.5")

    assert address_tracker.check("203.0.113.5", T0) is None
    # The older failures stay: one more failure blocks the address again.
    address_tracker.record_failure("203.0.113.5", T0)
    assert address_tracker.check("203.0.113.5", T0) == ADDRESS_WINDOW_SECONDS


def test_at_most_1000_addresses_are_kept_and_the_oldest_goes_first(address_tracker):
    fill_address(address_tracker, "203.0.113.1", ADDRESS_MAX_FAILURES, T0)
    for index in range(MAX_TRACKED_ADDRESSES):
        address_tracker.record_failure(f"10.{index // 256}.{index % 256}.1", T0)

    # "203.0.113.1" was the oldest of 1001 addresses and is gone.
    assert address_tracker.check("203.0.113.1", T0) is None
    fill_address(address_tracker, "203.0.113.1", ADDRESS_MAX_FAILURES, T0)
    assert address_tracker.check("203.0.113.1", T0) == ADDRESS_WINDOW_SECONDS


# --- The login route ------------------------------------------------------------------


@pytest.fixture
def fresh_throttle():
    from app.auth import throttle as throttle_module

    throttle_module.throttle.reset()
    yield throttle_module.throttle
    throttle_module.throttle.reset()


@pytest.fixture
def clock():
    box = {"now": T0}
    app.dependency_overrides[get_now] = lambda: box["now"]
    yield box
    app.dependency_overrides.pop(get_now, None)


@pytest.fixture
async def two_accounts(client, db_session):
    db_session.add_all(
        [
            User(username="Anna", password_hash=hash_password(PASSWORD)),
            User(username="Ben", password_hash=hash_password("ben-test-password-1")),
        ]
    )
    await db_session.commit()


def fail(client, username="anna", password="wrong-password-1"):
    response = client.post(
        "/api/auth/login", json={"username": username, "password": password}
    )
    assert response.status_code == 401
    return response


async def test_sixth_attempt_has_to_wait(client, db_session, clock, fresh_throttle, monkeypatch):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()

    checked = []
    real = passwords.verify_password

    async def spy(password, hashed):
        checked.append(hashed)
        return await real(password, hashed)

    monkeypatch.setattr(passwords, "verify_password", spy)
    for _ in range(MAX_FAILURES):
        fail(client)

    clock["now"] += timedelta(seconds=10)
    response = client.post(
        "/api/auth/login", json={"username": "anna", "password": PASSWORD}
    )

    assert response.status_code == 429
    assert response.headers["Retry-After"] == "20"
    assert "set-cookie" not in {key.lower() for key in response.headers}
    # No password check for a rejected attempt (design D5).
    assert len(checked) == MAX_FAILURES


async def test_login_after_the_wait_succeeds_and_resets(client, two_accounts, clock, fresh_throttle):
    for _ in range(MAX_FAILURES):
        fail(client)

    clock["now"] += timedelta(seconds=WAIT_SECONDS)
    response = client.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})

    assert response.status_code == 200
    assert fresh_throttle.check("anna", clock["now"]) is None


async def test_failure_after_the_wait_starts_a_new_wait(client, db_session, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()
    for _ in range(MAX_FAILURES):
        fail(client)

    clock["now"] += timedelta(seconds=WAIT_SECONDS)
    fail(client)

    assert client.post(
        "/api/auth/login", json={"username": "anna", "password": PASSWORD}
    ).status_code == 429


async def test_count_resets_after_15_minutes(client, db_session, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()
    for _ in range(4):
        fail(client)

    clock["now"] += timedelta(seconds=RESET_SECONDS)
    fail(client)  # failure 1 of a new run

    response = client.post(
        "/api/auth/login", json={"username": "anna", "password": PASSWORD}
    )
    assert response.status_code != 429
    assert response.status_code == 200


async def test_unknown_username_is_slowed_down_too(client, clock, fresh_throttle):
    for _ in range(MAX_FAILURES):
        fail(client, "ghost")

    response = client.post(
        "/api/auth/login", json={"username": "ghost", "password": PASSWORD}
    )

    assert response.status_code == 429


async def test_other_accounts_are_not_affected(client, two_accounts, clock, fresh_throttle):
    for _ in range(MAX_FAILURES):
        fail(client, "anna")

    response = client.post(
        "/api/auth/login", json={"username": "ben", "password": "ben-test-password-1"}
    )

    assert response.status_code == 200


async def test_parallel_attempts_are_counted_before_the_hash_check(
    client, db_session, clock, fresh_throttle
):
    # Design D5: the failure is counted before the hash check starts, so parallel
    # guesses for one name cannot all pass the limit while the first hashes run.
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()
    bodies = {"username": "anna", "password": "wrong-password-1"}

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(lambda _: client.post("/api/auth/login", json=bodies), range(6)))

    assert sorted(status.status_code for status in statuses) == [401] * 5 + [429]


# --- The login limit per client address (design D6) ------------------------------------


async def test_many_usernames_from_one_address(client, db_session, clock, fresh_throttle, monkeypatch):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()

    checked = []
    real = passwords.verify_password

    async def spy(password, hashed):
        checked.append(hashed)
        return await real(password, hashed)

    monkeypatch.setattr(passwords, "verify_password", spy)
    for index in range(ADDRESS_MAX_FAILURES):
        # Every username holds its own run of one failure, so only the address
        # limit can stop these attempts.
        fail(client, f"user{index}")

    response = client.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})

    assert response.status_code == 429
    assert response.headers["Retry-After"] == str(ADDRESS_WINDOW_SECONDS)
    assert "set-cookie" not in {key.lower() for key in response.headers}
    # No password hash is verified for the rejected login (design D6).
    assert len(checked) == ADDRESS_MAX_FAILURES


async def test_other_addresses_are_not_affected(db_session, clock, fresh_throttle, client_at):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()
    blocked = client_at("203.0.113.5")

    for index in range(ADDRESS_MAX_FAILURES):
        fail(blocked, f"user{index}")

    assert blocked.post("/api/auth/login", json={"username": "anna", "password": PASSWORD}).status_code == 429

    other = client_at("203.0.113.6")
    response = other.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})
    assert response.status_code == 200


async def test_success_does_not_clear_the_address(client, db_session, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()

    for index in range(ADDRESS_MAX_FAILURES - 1):
        fail(client, f"user{index}")  # 19 failures, each username its own run

    response = client.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})
    assert response.status_code == 200  # the success takes back only this one attempt

    fail(client, "user19")  # the 20th failure in the window

    response = client.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})
    assert response.status_code == 429
    assert response.headers["Retry-After"] == str(ADDRESS_WINDOW_SECONDS)


async def test_a_rejected_login_does_not_count_for_the_address(client, db_session, clock, fresh_throttle):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()

    for _ in range(MAX_FAILURES):
        fail(client, "anna")  # the username limit now rejects anna with 429
    for _ in range(3):
        assert client.post("/api/auth/login", json={"username": "anna", "password": "wrong-password-1"}).status_code == 429

    # The three rejections must not count for the address: the address holds the
    # five real failures, so thirteen more stay below its limit of 20.
    for index in range(13):
        fail(client, f"user{index}")


async def test_overlong_logins_count_for_the_address_not_for_the_username(
    client, db_session, clock, fresh_throttle
):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()

    for _ in range(ADDRESS_MAX_FAILURES):
        # The username limit would reject the 6th of these with 429 if they
        # counted for the username; they count only for the address.
        fail(client, "anna", "x" * 129)

    # The address limit now stops this address, for any username and password.
    response = client.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})
    assert response.status_code == 429
    assert response.headers["Retry-After"] == str(ADDRESS_WINDOW_SECONDS)


async def test_a_rejected_login_does_not_count_for_the_username(
    db_session, clock, fresh_throttle, client_at
):
    db_session.add(User(username="Anna", password_hash=hash_password(PASSWORD)))
    await db_session.commit()
    blocked = client_at("203.0.113.5")

    for index in range(ADDRESS_MAX_FAILURES):
        fail(blocked, f"user{index}")
    for _ in range(3):  # the address limit rejects these with 429
        assert blocked.post("/api/auth/login", json={"username": "anna", "password": PASSWORD}).status_code == 429

    # The three rejections must not count for the username: from another address,
    # anna reaches the wait only with her own five failures.
    other = client_at("203.0.113.6")
    for index in range(MAX_FAILURES):
        assert fail(other, "anna").status_code == 401
    response = other.post("/api/auth/login", json={"username": "anna", "password": PASSWORD})
    assert response.status_code == 429
    assert response.headers["Retry-After"] == str(WAIT_SECONDS)