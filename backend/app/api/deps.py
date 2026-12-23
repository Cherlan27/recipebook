"""Shared route dependencies: the current time and the logged-in user (design D1, D3)."""

from datetime import datetime

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.sessions import (
    EXTENSION_DELAY,
    SESSION_COOKIE_NAME,
    SESSION_DURATION,
    hash_session_token,
)
from app.core.config import settings
from app.db.session import get_db
from app.models import Session, User
from app.models.recipe import utcnow

UNAUTHENTICATED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated"
)


async def get_now() -> datetime:
    """The current time as a dependency, so tests can set it (design D3)."""
    return utcnow()


def set_session_cookie(response: Response, token: str) -> None:
    """Give the browser its session cookie (design D4)."""
    response.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        max_age=int(SESSION_DURATION.total_seconds()),
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.session_cookie_secure,
    )


async def require_user(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    now: datetime = Depends(get_now),
) -> User:
    """Answer the logged-in user of the request cookie, or 401 before any data work.

    Use extends the session to 30 days again when its last extension is at least a
    day old; then the cookie goes out again. Otherwise nothing is written (design D3).
    A blocked account loses its sessions at once: the query checks `blocked`.
    """
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        row = (
            await db.execute(
                select(Session, User)
                .join(User, Session.user_id == User.id)
                .where(Session.token_hash == hash_session_token(token))
            )
        ).first()
        if row is not None:
            session, user = row
            if not user.blocked and session.expires_at > now:
                if session.expires_at <= now + SESSION_DURATION - EXTENSION_DELAY:
                    session.expires_at = now + SESSION_DURATION
                    await db.commit()
                    set_session_cookie(response, token)
                return user
    raise UNAUTHENTICATED