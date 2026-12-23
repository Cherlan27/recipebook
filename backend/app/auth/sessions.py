"""Session tokens and the session cookie (design D3, D4, ADR-13).

The browser holds a random 256-bit token; the database stores only its SHA-256
hash, so a database leak does not hand out sessions.
"""

import hashlib
import secrets
from datetime import timedelta

SESSION_COOKIE_NAME = "recipebook_session"
SESSION_DURATION = timedelta(days=30)
# A request extends the session only when its last extension is at least this old,
# so normal use does not write to the database on every request (design D3).
EXTENSION_DELAY = timedelta(days=1)


def new_session_token() -> str:
    """A random 256-bit token for a new session."""
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    """The stored form of a token: its SHA-256 hash as hex."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()