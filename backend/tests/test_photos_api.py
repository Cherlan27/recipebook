"""The photo routes: PUT, GET and DELETE `/api/recipes/{id}/photo` (issue #4)."""

import io
import logging
import sqlite3
import struct
import zlib
from pathlib import Path

import pytest
from PIL import Image
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import settings
from app.models import Recipe
from app.photos.storage import version_path

pytestmark = pytest.mark.anyio

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
RED = (200, 30, 30)
BLUE = (30, 30, 200)


def jpeg_bytes(size: tuple[int, int] = (400, 300)) -> bytes:
    image = Image.new("RGB", size, RED)
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG")
    return buffer.getvalue()


def png_bytes(size: tuple[int, int] = (400, 300), transparent: bool = False) -> bytes:
    mode = "RGBA" if transparent else "RGB"
    image = Image.new(mode, size, (10, 180, 60, 0) if transparent else (10, 180, 60))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def webp_bytes(size: tuple[int, int] = (400, 300)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, BLUE).save(buffer, format="WEBP")
    return buffer.getvalue()


def truncated_jpeg() -> bytes:
    damaged = jpeg_bytes()
    return damaged[: len(damaged) // 2]


def mpo_bytes() -> bytes:
    """An MPO file with two pictures, the first red and the second blue."""
    first = Image.new("RGB", (40, 30), RED)
    second = Image.new("RGB", (40, 30), BLUE)
    buffer = io.BytesIO()
    first.save(buffer, format="MPO", save_all=True, append_images=[second])
    return buffer.getvalue()


def jpeg_with_broken_profile() -> bytes:
    """A valid JPEG whose embedded color profile is garbage bytes."""
    buffer = io.BytesIO()
    Image.new("RGB", (400, 300), RED).save(
        buffer, format="JPEG", icc_profile=b"this is not a color profile"
    )
    return buffer.getvalue()


def huge_header_png() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (100, 100)).save(buffer, format="PNG")
    patched = bytearray(buffer.getvalue())
    struct.pack_into(">II", patched, 16, 9000, 9000)
    patched[29:33] = struct.pack(">I", zlib.crc32(bytes(patched[12:29])))
    return bytes(patched)


def open_image(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data))


def stored_files() -> list[Path]:
    if not settings.upload_path.exists():
        return []
    return sorted(settings.upload_path.iterdir())


async def make_recipe(db_session, nr: int = 1, name: str = "Soup") -> Recipe:
    recipe = Recipe(nr=nr, name=name)
    db_session.add(recipe)
    await db_session.commit()
    return recipe


# --- PUT: a photo is stored for a recipe ------------------------------------------------


async def test_first_photo_stores_two_files_and_answers_the_recipe(client, db_session):
    # Scenario "First photo" (recipe-photo-api spec).
    await make_recipe(db_session)

    response = client.put("/api/recipes/1/photo", content=jpeg_bytes((4000, 3000)))

    assert response.status_code == 200
    token = response.json()["photo"]
    assert token
    served = client.get("/api/recipes/1/photo")
    assert served.status_code == 200
    assert served.headers["content-type"] == "image/jpeg"
    # Scenario "Large photo": exactly the two versions, 1600 px and 800 px.
    assert open_image(stored_files()[0].read_bytes()).size in ((1600, 1200), (800, 600))
    large = open_image(version_path(token, "large").read_bytes())
    small = open_image(version_path(token, "small").read_bytes())
    assert large.size == (1600, 1200)
    assert small.size == (800, 600)
    assert len(stored_files()) == 2


async def test_photo_is_replaced_and_the_old_files_are_gone(client, db_session):
    # Scenario "Photo is replaced" (recipe-photo-api spec).
    await make_recipe(db_session)
    first = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]

    second = client.put("/api/recipes/1/photo", content=png_bytes()).json()["photo"]

    assert second != first
    assert not version_path(first, "large").exists()
    assert not version_path(first, "small").exists()
    assert len(stored_files()) == 2


async def test_unknown_recipe_gets_404_and_stores_no_file(client):
    # Scenario "Unknown recipe" (recipe-photo-api spec).
    response = client.put("/api/recipes/999/photo", content=jpeg_bytes())

    assert response.status_code == 404
    assert stored_files() == []


@pytest.mark.parametrize(
    "content,type_",
    [(jpeg_bytes(), "image/jpeg"), (png_bytes(transparent=True), "image/png"), (webp_bytes(), "image/webp")],
)
async def test_accepted_formats_are_stored(client, db_session, content, type_):
    # Scenario "Accepted formats" (recipe-photo-api spec).
    await make_recipe(db_session)

    response = client.put("/api/recipes/1/photo", content=content, headers={"Content-Type": type_})

    assert response.status_code == 200
    assert response.json()["photo"]


async def test_too_large_body_is_refused_while_reading(client, db_session):
    # Scenario "Too large" (recipe-photo-api spec).
    await make_recipe(db_session)

    response = client.put("/api/recipes/1/photo", content=b"x" * (MAX_UPLOAD_BYTES + 1))

    assert response.status_code == 413
    assert response.json()["detail"]["message"]
    assert stored_files() == []


async def test_other_content_with_an_image_type_is_refused(client, db_session):
    # Scenario "Other content with an image type" (recipe-photo-api spec).
    await make_recipe(db_session)

    response = client.put(
        "/api/recipes/1/photo", content=b"just text", headers={"Content-Type": "image/jpeg"}
    )

    assert response.status_code == 415
    assert response.json()["detail"]["message"]
    assert stored_files() == []


async def test_damaged_image_keeps_the_old_photo(client, db_session):
    # Scenario "Damaged image" (recipe-photo-api spec).
    await make_recipe(db_session)
    old = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]

    response = client.put("/api/recipes/1/photo", content=truncated_jpeg())

    assert response.status_code == 422
    assert response.json()["detail"]["message"]
    assert client.get("/api/recipes/1").json()["photo"] == old
    assert len(stored_files()) == 2


async def test_too_many_pixels_is_refused(client, db_session):
    # Scenario "Too many pixels" (recipe-photo-api spec); the module test proves
    # that the header alone decides and nothing is decoded.
    await make_recipe(db_session)

    response = client.put("/api/recipes/1/photo", content=huge_header_png())

    assert response.status_code == 422
    assert response.json()["detail"]["message"]
    assert stored_files() == []


async def test_mpo_upload_is_stored_with_its_first_picture(client, db_session):
    # Scenario "JPEG with several pictures" (recipe-photo-api spec).
    await make_recipe(db_session)

    response = client.put("/api/recipes/1/photo", content=mpo_bytes())

    assert response.status_code == 200
    token = response.json()["photo"]
    stored = open_image(version_path(token, "large").read_bytes())
    assert stored.size == (40, 30)
    pixel = stored.getpixel((20, 15))
    assert sum((a - b) ** 2 for a, b in zip(pixel, RED)) < sum(
        (a - b) ** 2 for a, b in zip(pixel, BLUE)
    )


async def test_broken_color_profile_upload_is_stored(client, db_session):
    # Scenario "Broken color profile" (recipe-photo-api spec): the unreadable
    # profile is ignored, the answer is 200.
    await make_recipe(db_session)

    response = client.put("/api/recipes/1/photo", content=jpeg_with_broken_profile())

    assert response.status_code == 200
    assert response.json()["photo"]


async def test_a_failure_in_the_middle_of_the_processing_is_a_422(
    client, db_session, monkeypatch
):
    # Design D3: every failure while processing is a 422, never a 500. The
    # recipe and its photo stay, and no file is written.
    await make_recipe(db_session)

    def boom(*args, **kwargs):
        raise OSError("the decoder fell over")

    monkeypatch.setattr("app.photos.images.ImageOps.exif_transpose", boom)
    response = client.put("/api/recipes/1/photo", content=jpeg_bytes())

    assert response.status_code == 422
    assert response.json()["detail"]["message"]
    assert client.get("/api/recipes/1").json()["photo"] is None
    assert stored_files() == []


async def test_a_recipe_deleted_while_the_photo_is_processed_answers_404(
    client, db_session, tmp_path, monkeypatch
):
    # Design D4: the recipe is gone by the time the photo is stored -> 404,
    # and the new files are removed again.
    await make_recipe(db_session)

    from app.api.routes import photos as photos_module

    real_write = photos_module.write_versions

    def delete_recipe_then_write(token, versions):
        connection = sqlite3.connect(tmp_path / "recipes.db")
        connection.execute("DELETE FROM recipes WHERE id = 1")
        connection.commit()
        connection.close()
        real_write(token, versions)

    monkeypatch.setattr(photos_module, "write_versions", delete_recipe_then_write)
    response = client.put("/api/recipes/1/photo", content=jpeg_bytes())

    assert response.status_code == 404
    assert stored_files() == []


async def test_failed_commit_leaves_no_new_file_and_keeps_the_old_photo(
    client, db_session, monkeypatch
):
    # Design D4: the token is committed before the old files go away; when the
    # commit fails, the new files are removed again.
    await make_recipe(db_session)
    old = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]

    async def boom(self, *args, **kwargs):
        raise OperationalError("UPDATE recipes", {}, Exception("boom"))

    monkeypatch.setattr(AsyncSession, "commit", boom)
    with pytest.raises(OperationalError):
        client.put("/api/recipes/1/photo", content=png_bytes())

    assert client.get("/api/recipes/1").json()["photo"] == old
    assert [path.name for path in stored_files()] == [f"{old}-large.jpg", f"{old}-small.jpg"]


async def test_locked_database_leaves_no_new_file_and_keeps_the_old_photo(
    client, db_session, tmp_path
):
    # Design D4 (review R2): the UPDATE runs before the commit. When the
    # database is locked by another connection, the new files must still go
    # away and the old photo stay.
    await make_recipe(db_session)
    old = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]

    blocker = sqlite3.connect(tmp_path / "recipes.db", timeout=0.2)
    blocker.execute("BEGIN IMMEDIATE")
    try:
        with pytest.raises(OperationalError):
            client.put("/api/recipes/1/photo", content=png_bytes())

        assert client.get("/api/recipes/1").json()["photo"] == old
        assert [path.name for path in stored_files()] == [
            f"{old}-large.jpg",
            f"{old}-small.jpg",
        ]
    finally:
        blocker.rollback()
        blocker.close()


async def test_full_disk_while_writing_leaves_no_new_file_and_keeps_the_old_photo(
    client, db_session, monkeypatch
):
    # Design D4 (review R2): the disk fills up while the small version is
    # written. The large file that is already there must be removed again.
    await make_recipe(db_session)
    old = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]

    real_write_bytes = Path.write_bytes

    def write_small_fails(self, data):
        if self.name.endswith("-small.jpg"):
            raise OSError(28, "No space left on device")
        return real_write_bytes(self, data)

    monkeypatch.setattr(Path, "write_bytes", write_small_fails)
    with pytest.raises(OSError):
        client.put("/api/recipes/1/photo", content=png_bytes())

    assert client.get("/api/recipes/1").json()["photo"] == old
    assert [path.name for path in stored_files()] == [f"{old}-large.jpg", f"{old}-small.jpg"]


# --- GET: the photo is served -----------------------------------------------------------


async def test_both_sizes_are_served(client, db_session):
    # Scenario "Both sizes" (recipe-photo-api spec).
    await make_recipe(db_session)
    client.put("/api/recipes/1/photo", content=jpeg_bytes((4000, 3000)))

    large = client.get("/api/recipes/1/photo")
    small = client.get("/api/recipes/1/photo", params={"size": "small"})

    assert large.status_code == 200 and large.headers["content-type"] == "image/jpeg"
    assert open_image(large.content).size == (1600, 1200)
    assert small.status_code == 200
    assert open_image(small.content).size == (800, 600)


async def test_caching_depends_on_the_current_token(client, db_session):
    # Scenario "Caching" (recipe-photo-api spec).
    await make_recipe(db_session)
    token = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]

    current = client.get("/api/recipes/1/photo", params={"v": token})
    stale = client.get("/api/recipes/1/photo", params={"v": "0" * 32})
    without = client.get("/api/recipes/1/photo")

    assert "private" in current.headers["cache-control"]
    assert "immutable" in current.headers["cache-control"]
    assert stale.headers["cache-control"] == "no-store"
    assert without.headers["cache-control"] == "no-store"


async def test_missing_photo_answers_404(client, db_session):
    # Scenario "No photo" (recipe-photo-api spec).
    await make_recipe(db_session)

    assert client.get("/api/recipes/1/photo").status_code == 404
    assert client.get("/api/recipes/999/photo").status_code == 404


async def test_missing_file_answers_404(client, db_session):
    # A recipe whose file is gone (e.g. an older database restored alone) answers 404.
    await make_recipe(db_session)
    token = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]
    version_path(token, "large").unlink()

    assert client.get("/api/recipes/1/photo").status_code == 404


async def test_invalid_size_answers_422(client, db_session):
    await make_recipe(db_session)
    client.put("/api/recipes/1/photo", content=jpeg_bytes())

    assert client.get("/api/recipes/1/photo", params={"size": "huge"}).status_code == 422


# --- DELETE: a photo can be removed -------------------------------------------------------


async def test_photo_is_removed_and_deleting_again_is_fine(client, db_session):
    # Scenario "Photo is removed" (recipe-photo-api spec).
    await make_recipe(db_session)
    client.put("/api/recipes/1/photo", content=jpeg_bytes())

    first = client.delete("/api/recipes/1/photo")
    second = client.delete("/api/recipes/1/photo")

    assert first.status_code == 204
    assert second.status_code == 204
    assert client.get("/api/recipes/1").json()["photo"] is None
    assert stored_files() == []


async def test_deleting_an_unknown_recipe_photo_answers_404(client):
    assert client.delete("/api/recipes/999/photo").status_code == 404


async def test_recipe_with_a_photo_is_deleted_with_its_files(client, db_session):
    # Scenario "Recipe with a photo is deleted" (recipe-photo-api spec).
    await make_recipe(db_session)
    client.put("/api/recipes/1/photo", content=jpeg_bytes())

    response = client.delete("/api/recipes/1")

    assert response.status_code == 204
    assert stored_files() == []


async def test_file_that_cannot_be_deleted_is_logged_and_the_delete_succeeds(
    client, db_session, monkeypatch, caplog
):
    # Scenario "File cannot be deleted" (recipe-photo-api spec).
    await make_recipe(db_session)
    client.put("/api/recipes/1/photo", content=jpeg_bytes())

    def deny(self, missing_ok=False):
        raise PermissionError("denied")

    monkeypatch.setattr(Path, "unlink", deny)
    with caplog.at_level(logging.ERROR):
        response = client.delete("/api/recipes/1")

    assert response.status_code == 204
    assert client.get("/api/recipes/1").status_code == 404
    assert "-large.jpg" in caplog.text
    assert "-small.jpg" in caplog.text


# --- The photo field in the recipe answers -------------------------------------------------


async def test_list_and_detail_name_the_photo(client, db_session):
    # Scenario "Recipes with and without a photo" (recipe-api spec).
    with_photo = await make_recipe(db_session, nr=1, name="Soup")
    await make_recipe(db_session, nr=2, name="Bread")
    token = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]
    # The photo route committed on its own session; read the value back fresh.
    assert await db_session.scalar(select(Recipe.photo).where(Recipe.id == with_photo.id)) == token

    items = client.get("/api/recipes").json()["items"]
    detail = client.get("/api/recipes/1").json()
    without = client.get("/api/recipes/2").json()

    assert [item["photo"] for item in items] == [token, None]
    assert detail["photo"] == token
    assert without["photo"] is None


async def test_replacing_a_recipe_keeps_its_photo(client, db_session):
    # Scenario "Recipe with a photo is replaced" (recipe-api spec).
    await make_recipe(db_session)
    token = client.put("/api/recipes/1/photo", content=jpeg_bytes()).json()["photo"]

    response = client.put(
        "/api/recipes/1",
        json={
            "nr": 1, "name": "Soup with bread", "effort": None, "time_minutes": None,
            "servings": None, "kids_favorite": None, "ingredients": None, "steps": None, "tags": [],
        },
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Soup with bread"
    assert response.json()["photo"] == token


async def test_creating_a_recipe_ignores_a_photo_in_the_body(client):
    # Requirement "Recipe answers name the photo" (recipe-api spec): the photo
    # only ever comes from the photo route.
    response = client.post("/api/recipes", json={"nr": 1, "name": "Soup", "photo": "stolen"})

    assert response.status_code == 201
    assert response.json()["photo"] is None