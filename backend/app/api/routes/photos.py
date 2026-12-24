"""The photo routes of a recipe (issue #4, ADR-17).

PUT stores the raw request body as the photo, GET serves a version, DELETE removes it.
All of them sit in the protected router, so a missing session answers 401 (design D1).
"""

import asyncio
import threading

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

# 413, 415 and 422 are plain integers here, as in the other routes; `status` stays
# imported for the 204 and the router defaults.

from app.db.session import get_db
from app.models import Recipe
from app.photos.images import (
    ImageTooLargeError,
    PhotoVersions,
    UndecodableImageError,
    UnsupportedContentError,
    make_versions,
)
from app.photos.storage import delete_versions, new_token, version_path, write_versions
from app.schemas import RecipeDetail

router = APIRouter(prefix="/api/recipes/{recipe_id}/photo", tags=["photos"])

# The upload limit is enforced while reading the body (design D2).
MAX_UPLOAD_BYTES = 15 * 1024 * 1024

# One Uvicorn process on the Pi: a lock keeps a single photo in memory at a time
# (design D3); the image work runs in a worker thread so the loop stays free.
_process_lock = threading.Lock()


def _process(data: bytes) -> PhotoVersions:
    with _process_lock:
        return make_versions(data)


async def _read_body(request: Request) -> bytes:
    """Read the raw body and stop as soon as the limit is exceeded (design D2)."""
    chunks: list[bytes] = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail={"message": "The photo is too large. Choose one up to 15 MB."},
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.put("", response_model=RecipeDetail)
async def upload_photo(recipe_id: int, request: Request, db: AsyncSession = Depends(get_db)) -> Recipe:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    data = await _read_body(request)
    try:
        versions = await asyncio.to_thread(_process, data)
    except UnsupportedContentError as exc:
        raise HTTPException(
            status_code=415,
            detail={"message": "This file type does not work. Choose a JPEG, PNG or WebP photo."},
        ) from exc
    except (UndecodableImageError, ImageTooLargeError) as exc:
        raise HTTPException(status_code=422, detail={"message": str(exc)}) from exc

    # Order of file and database (design D4): write, commit the token, then delete
    # the old files. Any failure of the three steps -- a full disk while writing,
    # a locked database on the UPDATE or a failed commit -- removes the new files
    # and keeps the old photo. A recipe deleted meanwhile gets a 404, and its new
    # files go away too.
    token = new_token()
    try:
        write_versions(token, versions)
        old_token = recipe.photo
        result = await db.execute(update(Recipe).where(Recipe.id == recipe_id).values(photo=token))
        await db.commit()
    except Exception:
        delete_versions(token)
        await db.rollback()
        raise
    if result.rowcount == 0:
        # The row is gone: the recipe was deleted while the photo was processed.
        delete_versions(token)
        raise HTTPException(status_code=404, detail="Recipe not found")
    recipe.photo = token  # the answer only; the row carries the new token already
    if old_token:
        delete_versions(old_token)
    await db.refresh(recipe)
    return recipe


@router.get("")
async def get_photo(
    recipe_id: int,
    size: str = Query("large", pattern="^(large|small)$"),
    v: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Serve one version. `v` only decides the caching, never the file (design D5)."""
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None or recipe.photo is None:
        raise HTTPException(status_code=404, detail="Photo not found")
    # A missing file answers 404 (design D4). Reading it in one step keeps the
    # check and the read together: a file deleted between them (a concurrent
    # replacement) cannot slip through as a 500.
    path = version_path(recipe.photo, size)
    try:
        data = await asyncio.to_thread(path.read_bytes)
    except OSError:
        raise HTTPException(status_code=404, detail="Photo not found") from None
    cache = (
        "private, max-age=31536000, immutable"
        if v == recipe.photo
        else "no-store"
    )
    return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": cache})


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def delete_photo(recipe_id: int, db: AsyncSession = Depends(get_db)) -> None:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    # Commit first, then delete the files: a recipe without files is better than
    # files without a recipe (design D4).
    token = recipe.photo
    recipe.photo = None
    await db.commit()
    if token:
        delete_versions(token)