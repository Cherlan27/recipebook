"""Writing and deleting the photo files under a token (design D1, D4)."""

import logging
from pathlib import Path

import pytest

from app.core.config import settings
from app.photos.images import PhotoVersions
from app.photos.storage import delete_versions, new_token, version_path, write_versions


def test_new_token_is_32_hex_characters():
    token = new_token()

    assert len(token) == 32
    assert all(character in "0123456789abcdef" for character in token)


def test_write_versions_stores_both_files_under_the_token():
    token = new_token()

    write_versions(token, PhotoVersions(large=b"large-bytes", small=b"small-bytes"))

    assert version_path(token, "large").read_bytes() == b"large-bytes"
    assert version_path(token, "small").read_bytes() == b"small-bytes"
    assert version_path(token, "large").parent == settings.upload_path


def test_delete_versions_removes_both_files():
    token = new_token()
    write_versions(token, PhotoVersions(large=b"a", small=b"b"))

    delete_versions(token)

    assert not version_path(token, "large").exists()
    assert not version_path(token, "small").exists()


def test_delete_versions_of_a_missing_token_does_not_raise():
    delete_versions(new_token())  # nothing to remove: not an error (design D4)


def test_a_file_that_cannot_be_deleted_is_logged(tmp_path, monkeypatch, caplog):
    # Scenario "File cannot be deleted" (recipe-photo-api spec) on the module:
    # a failed delete is logged and does not fail the caller.
    token = new_token()
    write_versions(token, PhotoVersions(large=b"a", small=b"b"))

    def deny(self, missing_ok=False):
        raise PermissionError("denied")

    monkeypatch.setattr(Path, "unlink", deny)
    with caplog.at_level(logging.ERROR):
        delete_versions(token)

    assert version_path(token, "large").name in caplog.text
    assert version_path(token, "small").name in caplog.text


def test_delete_versions_ignores_a_missing_file_but_removes_the_other(tmp_path, monkeypatch, caplog):
    # The first delete removes the large file; deleting the small one fails.
    token = new_token()
    write_versions(token, PhotoVersions(large=b"a", small=b"b"))
    real_unlink = Path.unlink
    calls = {"count": 0}

    def fail_second(self, missing_ok=False):
        calls["count"] += 1
        if calls["count"] == 2:
            raise PermissionError("denied")
        real_unlink(self, missing_ok=missing_ok)

    monkeypatch.setattr(Path, "unlink", fail_second)
    with caplog.at_level(logging.ERROR):
        delete_versions(token)

    assert not version_path(token, "large").exists()
    assert version_path(token, "small").exists()
    assert "denied" in caplog.text


@pytest.mark.parametrize("size", ["large", "small"])
def test_version_path_follows_the_naming_rule(size):
    assert version_path("ab" * 16, size) == settings.upload_path / f"{'ab' * 16}-{size}.jpg"