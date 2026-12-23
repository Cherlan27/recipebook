"""The photo files under `settings.upload_path` (design D1, D4, ADR-17)."""

import logging
import secrets
from pathlib import Path

from app.core.config import settings
from app.photos.images import PhotoVersions

# Uvicorn configures only its own loggers, so this is one that reaches `docker compose logs`.
logger = logging.getLogger("uvicorn.error")

SIZES = ("large", "small")


def ensure_upload_path() -> None:
    """Create the photo folder and check it can be written; startup fails otherwise.

    The error names the path, so a misconfigured deployment can be fixed from the log.
    """
    upload_path = settings.upload_path
    try:
        upload_path.mkdir(parents=True, exist_ok=True)
        probe = upload_path / ".write-probe"
        probe.touch()
        probe.unlink()
    except OSError as exc:
        raise RuntimeError(f"Cannot use the photo folder {upload_path}: {exc}") from exc


def new_token() -> str:
    """A random name for the files of one upload; no part of a file name comes from the client."""
    return secrets.token_hex(16)


def version_path(token: str, size: str) -> Path:
    """Path of one stored version: `<token>-<size>.jpg` directly under the upload path."""
    return settings.upload_path / f"{token}-{size}.jpg"


def write_versions(token: str, versions: PhotoVersions) -> None:
    """Store both JPEG versions under a new token."""
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    version_path(token, "large").write_bytes(versions.large)
    version_path(token, "small").write_bytes(versions.small)


def delete_versions(token: str) -> None:
    """Remove both versions of a token.

    A file that cannot be deleted is logged and does not raise: an orphaned file is
    harmless, a recipe that points to a missing file is not (design D4).
    """
    for size in SIZES:
        path = version_path(token, size)
        try:
            path.unlink(missing_ok=True)
        except OSError as exc:
            logger.error("Cannot delete photo file %s: %s", path, exc)