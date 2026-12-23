"""Password hashing with Argon2id (design D6, ADR-13).

Hashing is expensive on purpose. It runs in a worker thread behind a limit of two,
so many parallel logins cannot exhaust the memory of the Raspberry Pi. An unknown or
blocked account verifies a fixed dummy hash, so its answer takes the same time.
"""

import asyncio
from asyncio import AbstractEventLoop

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

_hasher = PasswordHasher()

# A hash of a value nobody can log in with, verified for unknown and blocked accounts
# so their login costs the same time as a known one (design D6).
DUMMY_HASH = (
    "$argon2id$v=19$m=65536,t=3,p=4$+PJcDTOeXoR+J3gyAxq+cA$OIQini+jGJAYs1j2IvG9LQ3RhLYMK+R90X5DabPfP/A"
)

# One semaphore per event loop: asyncio primitives reject a loop other than the one
# they first ran on, and tests create a loop per test. The app itself has one loop.
_semaphores: dict[AbstractEventLoop, asyncio.Semaphore] = {}
_HASH_LIMIT = 2


def _semaphore() -> asyncio.Semaphore:
    loop = asyncio.get_running_loop()
    semaphore = _semaphores.get(loop)
    if semaphore is None:
        semaphore = asyncio.Semaphore(_HASH_LIMIT)
        _semaphores[loop] = semaphore
    return semaphore


def hash_password(password: str) -> str:
    """Argon2id hash of a password; only the account command calls this (design D7)."""
    return _hasher.hash(password)


async def verify_password(password: str, hashed: str) -> bool:
    """Check a password against a hash in a worker thread, at most two at a time.

    Never raises for a wrong password or a broken hash: both answer False.
    """
    async with _semaphore():
        try:
            # argon2-cffi takes the hash first and raises on a mismatch.
            return bool(await asyncio.to_thread(_hasher.verify, hashed, password))
        except (VerifyMismatchError, VerificationError):
            return False
        except InvalidHashError:
            # A stored value that is not an Argon2 hash at all also means "no match".
            return False