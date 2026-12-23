"""Login, current user and logout (user-auth spec, design D4, D6).

Every failure answers the same 401, so the API does not reveal which accounts
exist. An unknown or blocked account still costs one password hash check.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, Request, Response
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
from app.db.session import get_db
from app.models import Session, User
from app.models.normalize import search_key

router = APIRouter(prefix="/api/auth")

MAX_USERNAME_LENGTH = 50
MAX_PASSWORD_LENGTH = 128

INVALID_CREDENTIALS = {"detail": "Invalid username or password"}


class LoginBody(BaseModel):
    username: str
    password: str


class LoginResult(BaseModel):
    username: str


@router.post("/login")
async def login(
    body: LoginBody,
    response: Response,
    db: AsyncSession = Depends(get_db),
    now: datetime = Depends(get_now),
):
    """Start a session; overlong values get the normal 401 (design D6)."""
    if len(body.username) > MAX_USERNAME_LENGTH or len(body.password) > MAX_PASSWORD_LENGTH:
        raise UNAUTHENTICATED
    user = await db.scalar(select(User).where(User.username_key == search_key(body.username)))
    if user is not None and not user.blocked:
        password_ok = await passwords.verify_password(body.password, user.password_hash)
    else:
        # Unknown or blocked: verify a dummy hash, so the time does not reveal the name.
        await passwords.verify_password(body.password, passwords.DUMMY_HASH)
        password_ok = False
    if not password_ok:
        raise UNAUTHENTICATED

    token = new_session_token()
    db.add(
        Session(token_hash=hash_session_token(token), user_id=user.id, expires_at=now + SESSION_DURATION)
    )
    # A login cleans up what time has already ended (design D3).
    await db.execute(delete(Session).where(Session.expires_at <= now))
    await db.commit()
    set_session_cookie(response, token)
    return LoginResult(username=user.username)


@router.get("/me")
async def me(user: User = Depends(require_user)) -> LoginResult:
    return LoginResult(username=user.username)


@router.post("/logout", status_code=204)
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