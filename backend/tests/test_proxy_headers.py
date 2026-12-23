"""Uvicorn takes forwarding headers only from its own proxy (design D5, ADR-16).

The deployment sets `FORWARDED_ALLOW_IPS` to the fixed address of the Caddy
container, so a client cannot forge its address through `X-Forwarded-For`.
"""

import pytest
from uvicorn.config import Config
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

pytestmark = pytest.mark.anyio

PROXY = "203.0.113.10"
CLIENT = "198.51.100.7"
OTHER = "203.0.113.99"


@pytest.fixture
def middleware(monkeypatch):
    """The middleware Uvicorn builds with `FORWARDED_ALLOW_IPS` set to one address."""
    monkeypatch.setenv("FORWARDED_ALLOW_IPS", PROXY)
    config = Config("app.main:app", proxy_headers=True)
    # Uvicorn reads the environment variable into the setting it passes on.
    assert config.forwarded_allow_ips == PROXY

    seen: list[tuple[str, int]] = []

    async def stub(scope, receive, send):
        seen.append(scope["client"])

    wrapped = ProxyHeadersMiddleware(stub, trusted_hosts=config.forwarded_allow_ips)
    return wrapped, seen


async def run_with_forwarded_header(wrapped, client_address: str) -> None:
    """Sends one request from `client_address` that carries `X-Forwarded-For`."""

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        pass

    scope = {
        "type": "http",
        "client": (client_address, 5000),
        "headers": [(b"x-forwarded-for", CLIENT.encode())],
    }
    await wrapped(scope, receive, send)


async def test_forwarded_for_is_taken_from_the_trusted_proxy(middleware):
    wrapped, seen = middleware

    await run_with_forwarded_header(wrapped, PROXY)

    assert seen == [(CLIENT, 0)]


async def test_forwarded_for_from_another_address_is_ignored(middleware):
    wrapped, seen = middleware

    await run_with_forwarded_header(wrapped, OTHER)

    assert seen == [(OTHER, 5000)]