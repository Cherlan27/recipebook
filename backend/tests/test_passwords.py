import asyncio
import threading
import time

import pytest

from app.auth import passwords

pytestmark = pytest.mark.anyio


async def test_hash_uses_argon2id_and_verify_round_trips():
    hashed = passwords.hash_password("test-only-password")

    assert hashed.startswith("$argon2id$")
    assert await passwords.verify_password("test-only-password", hashed) is True
    assert await passwords.verify_password("wrong-password", hashed) is False


async def test_dummy_hash_verifies_to_false():
    assert passwords.DUMMY_HASH.startswith("$argon2id$")

    assert await passwords.verify_password("any-password", passwords.DUMMY_HASH) is False


async def test_at_most_two_hashes_run_at_the_same_time(monkeypatch):
    # Design D6: the hashing runs in worker threads behind a limit of two, so a Pi with
    # 4 GB never computes more than two Argon2 hashes (64 MiB each) at once.
    running = 0
    max_running = 0
    counter_lock = threading.Lock()

    def slow_verify(_password: str, _hashed: str) -> bool:
        nonlocal running, max_running
        with counter_lock:
            running += 1
            max_running = max(max_running, running)
        # A short overlap window: with the limit of two, the third hash can only
        # start after one of the first two finished.
        time.sleep(0.02)
        with counter_lock:
            running -= 1
        return False

    class FakeHasher:
        def verify(self, pw: str, hashed: str) -> bool:
            return slow_verify(pw, hashed)

    monkeypatch.setattr(passwords, "_hasher", FakeHasher())
    hashed = "$argon2id$not-a-real-hash"

    await asyncio.gather(*(passwords.verify_password("pw", hashed) for _ in range(6)))

    assert max_running >= 1  # the fakes really ran
    assert max_running <= 2


async def test_invalid_hash_answers_false_instead_of_raising():
    assert await passwords.verify_password("pw", "not-a-hash") is False