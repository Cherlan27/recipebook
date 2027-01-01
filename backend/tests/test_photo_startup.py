"""The photo folder is created and checked at startup (ADR 17, deployment spec)."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import create_app


def test_startup_creates_the_photo_folder(monkeypatch, tmp_path):
    # Scenario "Deployment supplies a photo location" (deployment spec).
    monkeypatch.setattr(settings, "database_path", tmp_path / "app.db")
    upload = tmp_path / "photos"
    monkeypatch.setattr(settings, "upload_path", upload)

    with TestClient(create_app()):
        pass

    assert upload.is_dir()


def test_startup_fails_when_the_photo_folder_is_not_usable(monkeypatch, tmp_path):
    # Scenario "Photo location is not usable" (deployment spec): the path lies below
    # an existing file, so it cannot be created.
    monkeypatch.setattr(settings, "database_path", tmp_path / "app.db")
    blocker = tmp_path / "blocker"
    blocker.write_text("not a directory")
    upload = blocker / "photos"
    monkeypatch.setattr(settings, "upload_path", upload)

    with pytest.raises(RuntimeError) as exc_info:
        with TestClient(create_app()):
            pytest.fail("the application must not start serving requests")

    assert str(upload) in str(exc_info.value)