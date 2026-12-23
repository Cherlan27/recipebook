"""Security headers on every answer of the app (design D7, ADR-16).

One place builds the headers for every answer, so pytest and the browser
checks test them. The headers deliberately live in the app and not in the
proxy: only answers of the app are covered by the checks.
"""

import logging

from fastapi import Request
from fastapi.responses import PlainTextResponse, Response
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import settings

# Scripts load only from the own origin. PrimeVue adds <style> elements at
# runtime, so styles need 'unsafe-inline'; scripts do not (design D7).
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; "
    "frame-ancestors 'none'"
)
# One year, no includeSubDomains, no preload (design D7).
HSTS_MAX_AGE = 31_536_000
# /docs and /redoc load their scripts from a CDN, so they get no CSP while
# they are switched on for development (design D7).
NO_CSP_PATHS = frozenset({"/docs", "/redoc"})

# The container log only carries this logger (design D11).
logger = logging.getLogger("uvicorn.error")


def security_headers(path: str, *, secure_cookie: bool) -> dict[str, str]:
    """The security headers for one answer of the app."""
    headers = {
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "same-origin",
    }
    if path not in NO_CSP_PATHS:
        headers["Content-Security-Policy"] = CSP
    if secure_cookie:
        headers["Strict-Transport-Security"] = f"max-age={HSTS_MAX_AGE}"
    return headers


class SecurityHeadersMiddleware:
    """Adds the security headers to every HTTP answer of the app."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope["path"]

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in security_headers(
                    path, secure_cookie=settings.session_cookie_secure
                ).items():
                    headers[name] = value
            await send(message)

        await self.app(scope, receive, send_with_headers)


async def unhandled_error(request: Request, exc: Exception) -> Response:
    """The 500 for an unhandled error. FastAPI gives the `Exception` handler to
    the outer server middleware, whose answer never passes the middleware
    stack, so this answer carries the security headers itself (design D7)."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    response = PlainTextResponse("Internal Server Error", status_code=500)
    for name, value in security_headers(
        request.url.path, secure_cookie=settings.session_cookie_secure
    ).items():
        response.headers[name] = value
    return response