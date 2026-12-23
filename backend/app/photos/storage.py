"""Storage of the recipe photo files (ADR-16)."""

from pathlib import Path

from app.core.config import settings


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


def version_path(token: str, size: str) -> Path:
    """Path of one stored version: `<token>-<size>.jpg` directly under the upload path."""
    return settings.upload_path / f"{token}-{size}.jpg"