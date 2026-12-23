"""Login, current user and logout (user-auth spec, design D4, D6).

Every failure answers the same 401, so the API does not reveal which accounts
exist. An unknown or blocked account still costs one password hash check.
"""

import logging
from datetime import datetime

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import UNAUTHENTICATED, get_now, require_user, set_session_cookie
from app.auth import passwords
from app.auth.sessions import (
    SESSION_COOKIE_NAME,
    SESSION_DURATION,
    hash_session_token,
    new_session_token,
)
from app.auth.throttle import WAIT_SECONDS, throttle
from app.db.session import get_db
from app.models import Session, User
from app.models.normalize import search_key

# Login is public; /me and /logout belong into the protected router (design D1).
login_router = APIRouter(prefix="/api/auth")
auth_router = APIRouter(prefix="/api/auth")

MAX_USERNAME_LENGTH = 50
MAX_PASSWORD_LENGTH = 128


def _is_utf8(value: str) -> bool:
    r"""A lone surrogate (JSON "\ud800") is no valid login value; it must not reach
    the password hash or the database, which would answer 500 instead of 401."""
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        return False
    return True

# The container log only carries this logger (design D11). It names the stored
# username, never the entered one, and never a password or a token.
logger = logging.getLogger("uvicorn.error")


class LoginBody(BaseModel):
    username: str
    password: str


class LoginResult(BaseModel):
    username: str


@login_router.post("/login")
async def login(
    body: LoginBody,
    response: Response,
    db: AsyncSession = Depends(get_db),
    now: datetime = Depends(get_now),
):
    """Start a session; overlong or invalid values get the normal 401 (design D6)."""
    if (
        len(body.username) > MAX_USERNAME_LENGTH
        or len(body.password) > MAX_PASSWORD_LENGTH
        or not _is_utf8(body.username)
        or not _is_utf8(body.password)
    ):
        # A failed login gets a log entry, never the entered value (design D11).
        logger.warning("Failed login: overlong or invalid username or password")
        raise UNAUTHENTICATED
    key = search_key(body.username)
    retry_after = throttle.check(key, now)
    if retry_after is not None:
        # A rejected attempt gets no entry of its own (design D11).
        return JSONResponse(
            status_code=429,
            content={"detail": "Too many failed attempts"},
            headers={"Retry-After": str(retry_after)},
        )
    # The failure counts before the hash check, so parallel guesses cannot pass
    # the limit while the first hashes run (design D5).
    wait_started = throttle.record_failure(key, now)
    user = await db.scalar(select(User).where(User.username_key == key))
    if user is not None and not user.blocked:
        password_ok = await passwords.verify_password(body.password, user.password_hash)
    else:
        # Unknown or blocked: verify a dummy hash, so the time does not reveal the name.
        await passwords.verify_password(body.password, passwords.DUMMY_HASH)
        password_ok = False
    if not password_ok:
        if user is None:
            # Without the entered value: people sometimes type a password here (D11).
            logger.warning("Failed login: unknown username")
        else:
            logger.warning('Failed login: "%s"', user.username)
        if wait_started:
            # Every start of a wait gets an entry, also the ones after the first
            # wait and the ones of an unknown username (never the entered name).
            if user is None:
                logger.warning("Login wait started: %d seconds", WAIT_SECONDS)
            else:
                logger.warning(
                    'Login wait started for "%s": %d seconds', user.username, WAIT_SECONDS
                )
        raise UNAUTHENTICATED

    throttle.clear(key)
    logger.info('Logged in: "%s"', user.username)
    token = new_session_token()
    db.add(
        Session(token_hash=hash_session_token(token), user_id=user.id, expires_at=now + SESSION_DURATION)
    )
    # A login cleans up what time has already ended (design D3).
    await db.execute(delete(Session).where(Session.expires_at <= now))
    await db.commit()
    set_session_cookie(response, token)
    return LoginResult(username=user.username)


@auth_router.get("/me")
async def me(user: User = Depends(require_user)) -> LoginResult:
    return LoginResult(username=user.username)


@auth_router.post("/logout", status_code=204)
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_user),
) -> None:
    """Delete the session of this request; other sessions of the account stay valid."""
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        await db.execute(delete(Session).where(Session.token_hash == hash_session_token(token)))
        await db.commit()
    response.delete_cookie(SESSION_COOKIE_NAME, path="/")