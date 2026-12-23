"""Security headers on every answer of the app (design D7, ADR-16)."""

import logging

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import create_app

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; "
    "frame-ancestors 'none'"
)
HSTS = "max-age=31536000"


@pytest.fixture
def plain_client(monkeypatch, tmp_path):
    """An app without a session that serves a small frontend build, so "/"
    answers 200 whatever the checkout holds (design D7)."""
    (tmp_path / "index.html").write_text("<html>recipebook</html>")
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)
    app = create_app()
    yield TestClient(app)
    app.dependency_overrides.clear()


def assert_security_headers(response, *, csp: bool = True) -> None:
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "same-origin"
    if csp:
        assert response.headers["content-security-policy"] == CSP
    else:
        assert "content-security-policy" not in response.headers


def test_headers_on_all_kinds_of_answers(plain_client):
    answers = [
        (plain_client.get("/"), 200),  # the user interface, a static file
        (plain_client.get("/health"), 200),
        (plain_client.get("/api/recipes"), 401),  # an API endpoint without a session
        (plain_client.get("/does/not/exist"), 404),  # an unknown path
    ]
    for response, status in answers:
        assert response.status_code == status
        assert_security_headers(response)


def test_a_500_answer_carries_the_headers(monkeypatch, tmp_path):
    # No frontend build, so the static mount does not shadow the test route.
    monkeypatch.setattr(settings, "frontend_dist", tmp_path / "missing")
    app = create_app()

    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError("test error")

    client = TestClient(app, raise_server_exceptions=False)
    response = client.get("/boom")

    assert response.status_code == 500
    assert_security_headers(response)


def test_the_docs_paths_keep_the_csp_when_the_documentation_is_off(plain_client):
    # With the documentation off, /docs and /redoc are normal 404 answers and
    # must carry the CSP; only the switched-on documentation loses it.
    response = plain_client.get("/docs")

    assert response.status_code == 404
    assert_security_headers(response)


def test_the_500_is_not_logged_by_the_app_itself(monkeypatch, tmp_path, caplog):
    # Starlette raises the exception again after the handler and Uvicorn logs
    # it, so the handler must not log it a second time.
    monkeypatch.setattr(settings, "frontend_dist", tmp_path / "missing")
    app = create_app()

    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError("test error")

    logger = logging.getLogger("uvicorn.error")
    old_propagate = logger.propagate
    logger.propagate = True
    try:
        with caplog.at_level(logging.ERROR, logger="uvicorn.error"):
            response = TestClient(app, raise_server_exceptions=False).get("/boom")
    finally:
        logger.propagate = old_propagate

    assert response.status_code == 500
    assert "Unhandled error" not in caplog.text


def test_a_cors_preflight_answer_carries_the_headers(plain_client):
    response = plain_client.options(
        "/api/recipes",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert_security_headers(response)


def test_hsts_only_when_the_secure_cookie_is_on(monkeypatch, tmp_path):
    (tmp_path / "index.html").write_text("<html>recipebook</html>")
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)

    monkeypatch.setattr(settings, "session_cookie_secure", True)
    secure = TestClient(create_app())
    assert secure.get("/health").headers["strict-transport-security"] == HSTS

    monkeypatch.setattr(settings, "session_cookie_secure", False)
    plain = TestClient(create_app())
    assert "strict-transport-security" not in plain.get("/health").headers


def test_api_documentation_gets_no_csp(monkeypatch, tmp_path):
    (tmp_path / "index.html").write_text("<html>recipebook</html>")
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)
    client = TestClient(create_app(docs=True))

    for path in ["/docs", "/redoc"]:
        response = client.get(path)
        assert response.status_code == 200
        assert_security_headers(response, csp=False)

    assert_security_headers(client.get("/health"))


def test_an_empty_cors_origin_list_gives_no_allow_origin(monkeypatch, tmp_path):
    (tmp_path / "index.html").write_text("<html>recipebook</html>")
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)
    monkeypatch.setattr(settings, "cors_allowed_origins", [])
    client = TestClient(create_app())

    response = client.get("/health", headers={"Origin": "http://localhost:5173"})

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


def test_the_default_still_allows_the_development_origin(plain_client):
    response = plain_client.get("/health", headers={"Origin": "http://localhost:5173"})

    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"