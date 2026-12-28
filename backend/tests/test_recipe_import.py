"""The bulk import command (issue #48): reading, checking, planning and writing."""

import asyncio
import io
import json
import signal
import sqlite3
import struct
import sys
import threading
import types
import zlib
from pathlib import Path

import pytest
from PIL import Image

from app import cli, recipe_import
from app.core.config import settings
from app.db.migrate import run_migrations
from app.photos.images import MAX_UPLOAD_BYTES

# The API-comparison tests use the async `client` and `db_session` fixtures of conftest.
pytestmark = pytest.mark.anyio


class Env:
    """The temporary world of one import test: database, photo folder, file root."""

    def __init__(self, database_path, upload_path, root):
        self.database_path = database_path
        self.upload_path = upload_path
        self.root = root

    @property
    def import_dir(self):
        """The folder the import file and its photos live in, like `data/import/`."""
        path = self.root / "import"
        path.mkdir(exist_ok=True)
        return path

    @property
    def source_photos(self):
        """The `photos` folder next to the import file; the tests create it."""
        return self.import_dir / "photos"

    def write_json(self, content, name="collection.json"):
        """Write the import file; a str goes in as raw UTF-8 text, bytes as-is."""
        path = self.import_dir / name
        if isinstance(content, bytes):
            path.write_bytes(content)
        elif isinstance(content, str):
            path.write_text(content, encoding="utf-8")
        else:
            path.write_text(json.dumps(content), encoding="utf-8")
        return path


@pytest.fixture
def env(tmp_path, monkeypatch) -> Env:
    """A migrated database and a photo folder in `tmp_path`, as the CLI would find them."""
    database_path = tmp_path / "app.db"
    run_migrations(database_path)
    upload_path = tmp_path / "photos"
    monkeypatch.setattr(settings, "database_path", database_path)
    monkeypatch.setattr(settings, "upload_path", upload_path)
    return Env(database_path, upload_path, tmp_path)


def rows(database_path, query):
    with sqlite3.connect(database_path) as connection:
        return connection.execute(query).fetchall()


def state(database_path, upload_path):
    """Everything an import must not change: the rows of recipes, tags and links, and the photo files."""
    with sqlite3.connect(database_path) as connection:
        recipes = connection.execute(
            "SELECT id, nr, name, effort, time_minutes, servings, kids_favorite,"
            " ingredients, steps, source_url, meal_prep, photo FROM recipes ORDER BY id"
        ).fetchall()
        tags = connection.execute("SELECT id, name, name_key FROM tags ORDER BY id").fetchall()
        links = connection.execute(
            "SELECT recipe_id, tag_id FROM recipe_tags ORDER BY recipe_id, tag_id"
        ).fetchall()
    files = sorted(p.name for p in upload_path.iterdir()) if upload_path.exists() else []
    return recipes, tags, links, files


class _Buf:
    def __init__(self):
        self.parts = []

    def write(self, text):
        self.parts.append(text)

    @property
    def text(self):
        return "".join(self.parts)


def run_import(env, write=False, name="collection.json", content=None):
    """Write the import file and run the command; answer (exit code, stdout, stderr)."""
    path = env.write_json(content, name) if content is not None else env.import_dir / name
    argv = ["import-recipes", str(path)]
    if write:
        argv.append("--write")
    real_out, real_err = sys.stdout, sys.stderr
    out_buf, err_buf = _Buf(), _Buf()
    box = {}

    def call():
        box["code"] = cli.main(argv)

    try:
        sys.stdout, sys.stderr = out_buf, err_buf
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            # No event loop here: the command runs in the main thread, so a real
            # signal reaches its handler (handlers work only in the main thread).
            call()
        else:
            # The CLI opens its own event loop, so inside a test loop it needs a thread.
            thread = threading.Thread(target=call)
            thread.start()
            thread.join()
    finally:
        sys.stdout, sys.stderr = real_out, real_err
    return box["code"], out_buf.text, err_buf.text


VALID = {"name": "Curry", "effort": 2, "servings": 4}


# --- 2.1 reading the file -------------------------------------------------


def test_missing_file_names_it_and_writes_nothing(env):
    before = state(env.database_path, env.upload_path)

    code, out, err = run_import(env, name="nope.json")

    assert code != 0
    assert "nope.json" in (out + err).lower()
    assert "does not exist" in (out + err).lower()
    assert state(env.database_path, env.upload_path) == before


def test_broken_json_stops_with_the_reason(env):
    before = state(env.database_path, env.upload_path)
    env.write_json('{"name": "Curry"', name="collection.json")  # raw, not a JSON string

    code, out, err = run_import(env)

    assert code != 0
    assert "collection.json" in (out + err)
    assert "not valid json" in (out + err).lower()
    assert state(env.database_path, env.upload_path) == before


def test_file_that_is_not_utf8_stops(env):
    before = state(env.database_path, env.upload_path)
    env.write_json(b'\xff\xfe[{"name": "Curry"}]')  # raw bytes in the import folder

    code, out, err = run_import(env)

    assert code != 0
    message = (out + err).lower()
    assert "collection.json" in message
    assert "not utf-8" in message  # the command names the real reason
    assert state(env.database_path, env.upload_path) == before


def test_json_object_instead_of_a_list_stops(env):
    before = state(env.database_path, env.upload_path)

    code, out, err = run_import(env, content={"recipes": []})

    assert code != 0
    assert "collection.json" in (out + err)
    assert "list of recipes" in (out + err).lower()
    assert state(env.database_path, env.upload_path) == before


@pytest.mark.parametrize("make_file", [False, True], ids=["no-file", "file-without-tables"])
def test_database_that_was_never_migrated_says_to_start_the_app_first(
    env, tmp_path, monkeypatch, make_file
):
    database_path = tmp_path / ("untouched.db" if make_file else "absent.db")
    if make_file:
        database_path.touch()  # a file with no tables at all
    monkeypatch.setattr(settings, "database_path", database_path)

    code, out, err = run_import(env, content=[VALID])

    assert code != 0
    assert "start the application once first" in (out + err).lower()
    if make_file:
        assert database_path.stat().st_size == 0  # the file stays untouched
    else:
        assert not database_path.exists()  # the command never creates the database file


# --- 2.2 the entries are checked before anything else ----------------------


def test_invalid_entries_are_all_named_and_nothing_is_written(env):
    before = state(env.database_path, env.upload_path)
    content = [
        VALID,  # 1: valid
        {"name": "Too much effort", "effort": 4},  # 2
        {"name": "Unknown field", "zeit": "10 min"},  # 3
        {"name": "Number inside", "nr": 3},  # 4
        {"effort": 2},  # 5: no name
    ]

    for write in (False, True):
        code, out, err = run_import(env, write=write, content=content)
        assert code != 0
        message = out + err
        # every invalid entry: its position, the field and the reason, the name where there is one
        assert "Entry 2" in message and "Too much effort" in message and "effort" in message
        assert "Entry 3" in message and "Unknown field" in message and "zeit" in message
        assert "Entry 4" in message and "Number inside" in message and "nr" in message
        assert "Entry 5" in message and "name" in message
        assert state(env.database_path, env.upload_path) == before


def test_same_name_twice_in_the_file_names_both_entries(env):
    before = state(env.database_path, env.upload_path)
    content = [{"name": "Käsekuchen"}, {"name": " käsekuchen "}]

    code, out, err = run_import(env, content=content)

    assert code != 0
    message = out + err
    assert "Entry 1" in message and "Entry 2" in message
    assert "Käsekuchen" in message
    assert state(env.database_path, env.upload_path) == before

# --- 3.1 the plan and the report of the dry run ---------------------------


def seed_recipe(database_path, nr, name):
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO recipes (nr, name, name_key) VALUES (?, ?, ?)",
            (nr, name, name.strip().casefold()),
        )


def seed_tag(database_path, name):
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO tags (name, name_key) VALUES (?, ?)",
            (name, name.strip().casefold()),
        )


def test_dry_run_reports_numbers_skips_and_new_tags_without_writing(env):
    seed_recipe(env.database_path, 1, "Soup")
    seed_tag(env.database_path, "Beilage")
    before = state(env.database_path, env.upload_path)
    content = [
        {"name": "soup", "tags": ["beilage"]},  # skipped: the name exists
        {"name": "Curry", "tags": ["Vegetarisch", "beilage"]},
        {"name": "Bread"},
    ]

    code, out, err = run_import(env, content=content)

    assert code == 0
    assert "Curry" in out and "Bread" in out
    assert "2. Curry" in out and "3. Bread" in out  # the numbers continue after 1
    assert "soup" in out.lower()  # named as skipped
    assert "Vegetarisch" in out  # named as a new tag
    assert "Beilage" not in out  # an existing tag is not new
    assert "nothing was written" in out.lower()
    assert "--write" in out  # says how to import
    assert state(env.database_path, env.upload_path) == before
    assert not env.upload_path.exists()  # the dry run creates no photo folder


def test_numbers_continue_after_the_highest_number_in_the_report(env):
    seed_recipe(env.database_path, 1, "Salat")
    seed_recipe(env.database_path, 7, "Soup")
    before = state(env.database_path, env.upload_path)
    content = [{"name": "Curry"}, {"name": "Soup"}, {"name": "Bread"}]

    code, out, err = run_import(env, content=content)

    assert code == 0
    assert "8. Curry" in out
    assert "9. Bread" in out
    assert "7. Soup" not in out  # a skipped entry uses no number
    assert state(env.database_path, env.upload_path) == before


def test_empty_database_starts_the_numbers_at_one_in_the_report(env):
    content = [{"name": "Curry"}, {"name": "Bread"}]

    code, out, err = run_import(env, content=content)

    assert code == 0
    assert "1. Curry" in out
    assert "2. Bread" in out


def test_existing_tag_is_reused_and_only_new_tags_are_reported(env):
    seed_tag(env.database_path, "Beilage")
    content = [
        {"name": "Curry", "tags": ["beilage", "Vegetarisch"]},
        {"name": "Bread", "tags": ["vegetarisch"]},
    ]

    code, out, err = run_import(env, content=content)

    assert code == 0
    assert "Vegetarisch" in out
    assert "Beilage" not in out


# --- 4.1 the import with --write -------------------------------------------


@pytest.fixture
def api(tmp_path, monkeypatch, client):
    """The import environment and an API client on the same database (conftest's `client`)."""
    database_path = tmp_path / "recipes.db"
    monkeypatch.setattr(settings, "database_path", database_path)
    monkeypatch.setattr(settings, "upload_path", tmp_path / "photos")
    return types.SimpleNamespace(
        env=Env(database_path, tmp_path / "photos", tmp_path), client=client
    )


async def test_import_after_the_dry_run_creates_the_recipes_with_all_fields(api):
    content = [
        {
            "name": "  Curry  ",
            "effort": 2,
            "time_minutes": 25,
            "servings": 4,
            "kids_favorite": 7,
            "ingredients": "200 g Curry",
            "steps": "Kochen",
            "tags": ["Vegetarisch", "beilage"],
            "source_url": "example.com/soup",
            "meal_prep": True,
        }
    ]
    dry_code, dry_out, _ = run_import(api.env, content=content)
    write_code, write_out, _ = run_import(api.env, write=True, content=content)

    assert dry_code == 0 and write_code == 0
    # the same report about what it did: recipe, number, new tag
    assert "1. Curry" in dry_out and "1. Curry" in write_out
    assert "Vegetarisch" in dry_out and "Vegetarisch" in write_out

    body = api.client.get("/api/recipes").json()
    assert body["total"] == 1
    [entry] = body["items"]
    assert entry == {
        "id": entry["id"],
        "nr": 1,
        "name": "Curry",
        "effort": 2,
        "time_minutes": 25,
        "kids_favorite": 7,
        "tags": ["Vegetarisch", "beilage"],  # sorted by the API
        "photo": None,
        "meal_prep": True,
    }
    detail = api.client.get(f"/api/recipes/{entry['id']}").json()
    assert detail["servings"] == 4
    assert detail["ingredients"] == "200 g Curry"
    assert detail["steps"] == "Kochen"
    assert detail["source_url"] == "https://example.com/soup"


async def test_values_are_stored_as_through_the_api(api):
    content = [{"name": "  Suppe  ", "source_url": "example.com/soup"}]

    code, out, err = run_import(api.env, write=True, content=content)

    assert code == 0
    detail = api.client.get("/api/recipes/1").json()
    assert detail["name"] == "Suppe"  # stored without the surrounding spaces
    assert detail["source_url"] == "https://example.com/soup"


async def test_second_run_skips_every_entry_and_changes_nothing(api):
    content = [{"name": "Curry"}, {"name": "Bread", "tags": ["Quick"]}]
    first_code, _, _ = run_import(api.env, write=True, content=content)
    assert first_code == 0
    before = state(api.env.database_path, api.env.upload_path)

    code, out, err = run_import(api.env, write=True, content=content)

    assert code == 0
    assert "Curry" in out and "Bread" in out  # both reported as skipped
    assert "Skipped" in out
    assert state(api.env.database_path, api.env.upload_path) == before


async def test_name_that_differs_only_in_case_is_skipped(api):
    seed_recipe(api.env.database_path, 1, "Käsekuchen")
    with sqlite3.connect(api.env.database_path) as connection:
        connection.execute("UPDATE recipes SET servings = 4")
    before = state(api.env.database_path, api.env.upload_path)
    content = [{"name": "KÄSEKUCHEN", "servings": 8}]

    code, out, err = run_import(api.env, write=True, content=content)

    assert code == 0
    assert "Skipped" in out
    recipes = rows(api.env.database_path, "SELECT name, servings FROM recipes")
    assert recipes == [("Käsekuchen", 4)]  # name and servings unchanged
    assert state(api.env.database_path, api.env.upload_path) == before


async def test_numbers_continue_in_the_database(api):
    seed_recipe(api.env.database_path, 1, "Salat")
    seed_recipe(api.env.database_path, 7, "Soup")
    content = [{"name": "Curry"}, {"name": "Soup"}, {"name": "Bread"}]

    code, out, err = run_import(api.env, write=True, content=content)

    assert code == 0
    numbers = rows(api.env.database_path, "SELECT nr, name FROM recipes ORDER BY nr")
    assert numbers == [(1, "Salat"), (7, "Soup"), (8, "Curry"), (9, "Bread")]


async def test_empty_database_gets_the_numbers_one_and_two(api):
    content = [{"name": "Curry"}, {"name": "Bread"}]

    code, out, err = run_import(api.env, write=True, content=content)

    assert code == 0
    numbers = rows(api.env.database_path, "SELECT nr, name FROM recipes ORDER BY nr")
    assert numbers == [(1, "Curry"), (2, "Bread")]


async def test_existing_and_new_tags_in_the_database(api):
    seed_tag(api.env.database_path, "Beilage")
    content = [
        {"name": "Curry", "tags": ["beilage", "Vegetarisch"]},
        {"name": "Bread", "tags": ["vegetarisch"]},
    ]

    code, out, err = run_import(api.env, write=True, content=content)

    assert code == 0
    tags = rows(api.env.database_path, "SELECT name FROM tags ORDER BY name")
    assert tags == [("Beilage",), ("Vegetarisch",)]  # reused keeps its spelling
    links = rows(
        api.env.database_path,
        "SELECT r.name, t.name FROM recipe_tags JOIN recipes r ON r.id = recipe_tags.recipe_id"
        " JOIN tags t ON t.id = recipe_tags.tag_id ORDER BY r.name, t.name",
    )
    assert links == [("Bread", "Vegetarisch"), ("Curry", "Beilage"), ("Curry", "Vegetarisch")]


# --- 5.1 the folder `photos` and the check of `photo_file` -----------------


def jpeg_bytes(size: tuple[int, int], color=(200, 30, 30)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="JPEG")
    return buffer.getvalue()


def jpeg_with_location_and_comment(size: tuple[int, int] = (2000, 1000)) -> bytes:
    """A JPEG whose EXIF carries a GPS location and a JPEG comment; a minimal
    little-endian TIFF: IFD0 with one GPSInfo pointer, one GPS IFD."""
    gps_offset = 26  # 8-byte TIFF header + 2 + 12 + 4 for IFD0
    lat_offset = gps_offset + 2 + 5 * 12 + 4  # after the GPS IFD
    lon_offset = lat_offset + 24
    ifd0 = struct.pack("<H", 1)
    ifd0 += struct.pack("<HHII", 0x8825, 4, 1, gps_offset)  # GPSInfo pointer
    ifd0 += struct.pack("<I", 0)
    gps = struct.pack("<H", 5)
    gps += struct.pack("<HHI", 0x0000, 1, 4) + b"\x02\x03\x00\x00"  # GPSVersionID
    gps += struct.pack("<HHI", 0x0001, 2, 2) + b"N\x00\x00\x00"  # GPSLatitudeRef
    gps += struct.pack("<HHII", 0x0002, 5, 3, lat_offset)  # GPSLatitude
    gps += struct.pack("<HHI", 0x0003, 2, 2) + b"E\x00\x00\x00"  # GPSLongitudeRef
    gps += struct.pack("<HHII", 0x0004, 5, 3, lon_offset)  # GPSLongitude
    gps += struct.pack("<I", 0)
    tiff = (
        b"II*\x00"
        + struct.pack("<I", 8)
        + ifd0
        + gps
        + struct.pack("<IIIIII", 52, 1, 0, 1, 24, 1)  # 52 degrees 0 min 24 s
        + struct.pack("<IIIIII", 13, 1, 0, 1, 0, 1)  # 13 degrees 0 min 0 s
    )
    image = Image.new("RGB", size, (200, 30, 30))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", exif=b"Exif\x00\x00" + tiff, comment=b"a private comment")
    return buffer.getvalue()


def png_with_big_header(size: tuple[int, int]) -> bytes:
    """A small, valid PNG whose header declares other dimensions; the pixel check
    refuses it from the header alone, as the upload does (design D3)."""
    buffer = io.BytesIO()
    Image.new("RGB", (100, 100)).save(buffer, format="PNG")
    patched = bytearray(buffer.getvalue())
    struct.pack_into(">II", patched, 16, size[0], size[1])
    patched[29:33] = struct.pack(">I", zlib.crc32(bytes(patched[12:29])))
    return bytes(patched)


BAD_PHOTO_FILES = ["../secret.jpg", r"..\secret.jpg", "/etc/secret.jpg", "sub/secret.jpg", "..", ""]


@pytest.mark.parametrize("photo_file", BAD_PHOTO_FILES)
def test_photo_file_outside_the_folder_makes_the_entry_invalid(env, photo_file):
    before = state(env.database_path, env.upload_path)
    (env.source_photos.parent / "secret.jpg").write_bytes(b"secret")  # never read

    for write in (False, True):
        code, out, err = run_import(
            env, write=write, content=[{"name": "Curry", "photo_file": photo_file}]
        )
        assert code != 0
        assert "photo_file" in (out + err)
        assert state(env.database_path, env.upload_path) == before


def test_symlink_that_leads_out_of_the_folder_makes_the_entry_invalid(env, tmp_path):
    secret = tmp_path / "secret.jpg"
    secret.write_bytes(b"secret")
    env.source_photos.mkdir(parents=True)
    try:
        (env.source_photos / "linked.jpg").symlink_to(secret)
    except (OSError, NotImplementedError) as exc:
        pytest.skip(f"this system cannot create symbolic links: {exc}")
    before = state(env.database_path, env.upload_path)

    code, out, err = run_import(
        env, write=True, content=[{"name": "Curry", "photo_file": "linked.jpg"}]
    )

    assert code != 0
    assert "photo_file" in (out + err)
    assert state(env.database_path, env.upload_path) == before


def test_photo_folder_that_is_missing_stops_the_command(env):
    before = state(env.database_path, env.upload_path)
    content = [{"name": "Curry", "photo_file": "curry.jpg"}]

    for write in (False, True):
        code, out, err = run_import(env, write=write, content=content)
        assert code != 0
        assert "photos" in (out + err)  # the message names the folder
        assert state(env.database_path, env.upload_path) == before


# --- 5.2 reading and processing the photos ---------------------------------


async def test_photo_is_imported_like_an_upload(api):
    api.env.source_photos.mkdir(parents=True)
    source = jpeg_with_location_and_comment()
    # The source really carries a location in its EXIF and a comment.
    source_image = Image.open(io.BytesIO(source))
    assert source_image.getexif().get_ifd(0x8825)
    assert source_image.info.get("comment")
    (api.env.source_photos / "curry.jpg").write_bytes(source)
    content = [{"name": "Curry", "photo_file": "curry.jpg"}]

    code, out, err = run_import(api.env, write=True, content=content)

    assert code == 0
    detail = api.client.get("/api/recipes/1").json()
    assert detail["photo"]  # the recipe has a photo
    response = api.client.get("/api/recipes/1/photo")
    assert response.status_code == 200
    image = Image.open(io.BytesIO(response.content))
    assert image.format == "JPEG"
    assert max(image.size) == 1600  # at most 1600 pixels on the longest side
    # No metadata: neither the EXIF with the location nor the comment survives.
    assert "exif" not in image.info and not image.info.get("comment")


def test_photos_that_cannot_be_used_are_reported_and_the_recipes_stay_without_them(env):
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "text.jpg").write_text("This is not an image.", encoding="utf-8")
    with (env.source_photos / "huge.jpg").open("wb") as handle:
        handle.truncate(MAX_UPLOAD_BYTES + 1)  # 15 MB plus one byte
    (env.source_photos / "big.png").write_bytes(png_with_big_header((5000, 4000)))
    content = [
        {"name": "Curry", "photo_file": "missing.jpg"},
        {"name": "Text", "photo_file": "text.jpg"},
        {"name": "Huge", "photo_file": "huge.jpg"},
        {"name": "Big", "photo_file": "big.png"},
    ]

    code, out, err = run_import(env, write=True, content=content)

    assert code == 0
    assert "missing.jpg" in out and "missing" in out.lower()
    assert "text.jpg" in out and "not an image" in out.lower()
    assert "huge.jpg" in out and "too large" in out.lower()
    assert "big.png" in out and "pixels" in out.lower()
    stored = rows(env.database_path, "SELECT name, photo FROM recipes ORDER BY name")
    assert stored == [("Big", None), ("Curry", None), ("Huge", None), ("Text", None)]


async def test_dry_run_and_import_report_the_same_photo_problems(api):
    api.env.source_photos.mkdir(parents=True)
    (api.env.source_photos / "curry.jpg").write_bytes(jpeg_bytes((64, 64)))
    content = [
        {"name": "Curry", "photo_file": "curry.jpg"},
        {"name": "Bread", "photo_file": "missing.jpg"},
    ]

    dry_code, dry_out, _ = run_import(api.env, content=content)
    assert dry_code == 0
    assert "missing.jpg" in dry_out and "missing" in dry_out.lower()
    assert state(api.env.database_path, api.env.upload_path) == (
        [],
        [],
        [],
        [],
    )  # the dry run wrote nothing, also no photo file
    assert not api.env.upload_path.exists() or not list(api.env.upload_path.iterdir())

    write_code, write_out, _ = run_import(api.env, write=True, content=content)
    assert write_code == 0
    # the same report about the photo problem
    assert "missing.jpg" in write_out and "missing" in write_out.lower()
    photos = rows(api.env.database_path, "SELECT name, photo FROM recipes ORDER BY name")
    assert [name for name, _ in photos] == ["Bread", "Curry"]
    assert photos[0][1] is None  # Bread without a photo
    assert photos[1][1] is not None  # Curry with its token
    stored = sorted(p.name for p in api.env.upload_path.iterdir())
    assert len(stored) == 2  # the large and the small version


def test_the_size_is_checked_before_the_file_is_read(env, monkeypatch):
    env.source_photos.mkdir(parents=True)
    with (env.source_photos / "huge.jpg").open("wb") as handle:
        handle.truncate(MAX_UPLOAD_BYTES + 1)

    def never_read(self):
        raise AssertionError("the file must not be read")

    monkeypatch.setattr(Path, "read_bytes", never_read)  # any read of any file fails
    content = [{"name": "Curry", "photo_file": "huge.jpg"}]

    code, out, err = run_import(env, content=content)

    assert code == 0
    assert "huge.jpg" in out and "too large" in out.lower()


def test_photo_of_a_skipped_entry_is_not_processed(env):
    seed_recipe(env.database_path, 1, "Soup")
    env.source_photos.mkdir(parents=True)
    content = [
        {"name": "Soup", "photo_file": "missing.jpg"},
        {"name": "Curry"},
    ]

    code, out, err = run_import(env, write=True, content=content)

    assert code == 0
    assert "missing.jpg" not in out  # the photo of the skipped entry was not processed
    stored = rows(
        env.database_path, "SELECT name, photo FROM recipes WHERE name = 'Curry'"
    )
    assert stored == [("Curry", None)]




def test_failure_while_saving_imports_nothing_and_removes_the_photos(env, monkeypatch):
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "a.jpg").write_bytes(jpeg_bytes((64, 64)))
    (env.source_photos / "b.jpg").write_bytes(jpeg_bytes((64, 64), (30, 30, 200)))
    real_make = recipe_import.make_versions
    calls = {"count": 0}

    def make_then_take_a_number(data):
        versions = real_make(data)
        calls["count"] += 1
        if calls["count"] == 1:
            # another recipe takes the number of the SECOND entry (Bread, nr 2) while
            # the photos are processed; the first recipe (Curry, nr 1) is free
            with sqlite3.connect(env.database_path) as connection:
                connection.execute(
                    "INSERT INTO recipes (nr, name, name_key) VALUES (2, 'Other', 'other')"
                )
        return versions

    monkeypatch.setattr(recipe_import, "make_versions", make_then_take_a_number)
    content = [
        {
            "name": "Curry",
            "photo_file": "a.jpg",
            "tags": ["Quick"],
            "steps": "Chop the horseradish slowly and taste the broth.",
        },
        {"name": "Bread", "photo_file": "b.jpg", "tags": ["Quick"]},
    ]

    code, out, err = run_import(env, write=True, content=content)

    assert code != 0
    message = out + err
    assert "nothing was imported" in message.lower()
    # the short message of design D3: a recipe was created, run the command again
    assert "created" in message.lower()
    assert "run the command again" in message.lower()
    # neither the values of the recipes nor the SQL statement reach the message (R4)
    assert "horseradish" not in message
    assert "INSERT" not in message
    # only the recipe that took the number is stored; no tag and no photo file of the run
    assert rows(env.database_path, "SELECT nr, name FROM recipes") == [(2, "Other")]
    assert rows(env.database_path, "SELECT id FROM tags") == []
    assert list(env.upload_path.iterdir()) == []


def test_failure_while_storing_a_photo_imports_nothing_and_removes_the_photos(env, monkeypatch):
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "a.jpg").write_bytes(jpeg_bytes((64, 64)))
    (env.source_photos / "b.jpg").write_bytes(jpeg_bytes((64, 64), (30, 30, 200)))
    real_write = recipe_import.write_versions
    calls = {"count": 0}

    def flaky_write(token, versions):
        calls["count"] += 1
        if calls["count"] == 2:
            raise OSError("The disk is full")  # the second photo cannot be stored
        real_write(token, versions)

    monkeypatch.setattr(recipe_import, "write_versions", flaky_write)
    content = [
        {"name": "Curry", "photo_file": "a.jpg", "tags": ["Quick"]},
        {"name": "Bread", "photo_file": "b.jpg", "tags": ["Quick"]},
    ]

    code, out, err = run_import(env, write=True, content=content)

    assert code != 0
    assert "nothing was imported" in (out + err).lower()
    assert rows(env.database_path, "SELECT id FROM recipes") == []
    assert rows(env.database_path, "SELECT id FROM tags") == []
    assert list(env.upload_path.iterdir()) == []  # the first photo was removed again


def test_stopping_the_operator_imports_nothing_and_removes_the_photos(env, monkeypatch):
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "a.jpg").write_bytes(jpeg_bytes((64, 64)))
    (env.source_photos / "b.jpg").write_bytes(jpeg_bytes((64, 64), (30, 30, 200)))
    real_make = recipe_import.make_versions
    calls = {"count": 0}

    def make_then_stop(data):
        versions = real_make(data)
        calls["count"] += 1
        if calls["count"] == 2:
            raise KeyboardInterrupt  # Ctrl+C while the second photo is processed
        return versions

    monkeypatch.setattr(recipe_import, "make_versions", make_then_stop)
    content = [
        {"name": "Curry", "photo_file": "a.jpg", "tags": ["Quick"]},
        {"name": "Bread", "photo_file": "b.jpg", "tags": ["Quick"]},
    ]

    code, out, err = run_import(env, write=True, content=content)

    assert code != 0
    assert "nothing was imported" in (out + err).lower()
    assert rows(env.database_path, "SELECT id FROM recipes") == []
    assert rows(env.database_path, "SELECT id FROM tags") == []
    assert list(env.upload_path.iterdir()) == []  # the first photo was removed again


def test_files_of_stored_recipes_stay_when_the_run_stops_after_the_commit(env, monkeypatch):
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "a.jpg").write_bytes(jpeg_bytes((64, 64)))
    real_store = recipe_import._store

    async def store_then_stop(plan):
        await real_store(plan)  # the transaction is committed
        raise KeyboardInterrupt

    monkeypatch.setattr(recipe_import, "_store", store_then_stop)
    content = [{"name": "Curry", "photo_file": "a.jpg"}]

    code, out, err = run_import(env, write=True, content=content)

    stored = rows(env.database_path, "SELECT nr, name, photo FROM recipes")
    assert len(stored) == 1 and stored[0][2]  # the recipe is stored with its token
    assert len(list(env.upload_path.iterdir())) == 2  # its photo files stay
    # The message says the import was done before the stop, not "nothing imported".
    assert "stored before the command stopped" in (out + err).lower()
    assert "nothing was imported" not in (out + err).lower()


def test_recipe_with_the_same_number_and_name_stored_during_the_photos_imports_nothing(
    env, monkeypatch
):
    """R1: the number and the name of the first planned recipe are no proof for this run."""
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "a.jpg").write_bytes(jpeg_bytes((64, 64)))
    real_make = recipe_import.make_versions
    calls = {"count": 0}

    def make_then_store_the_same_recipe(data):
        versions = real_make(data)
        calls["count"] += 1
        if calls["count"] == 1:
            # somebody stores the first planned recipe, number and name alike,
            # while the photo of this run is processed
            with sqlite3.connect(env.database_path) as connection:
                connection.execute(
                    "INSERT INTO recipes (nr, name, name_key) VALUES (1, 'Curry', 'curry')"
                )
        return versions

    monkeypatch.setattr(recipe_import, "make_versions", make_then_store_the_same_recipe)
    content = [{"name": "Curry", "photo_file": "a.jpg"}]

    code, out, err = run_import(env, write=True, content=content)

    assert code != 0
    message = out + err
    assert "nothing was imported" in message.lower()
    assert "stored before the command stopped" not in message.lower()
    # only the recipe of the other person is stored, and no file of this run remains
    assert rows(env.database_path, "SELECT nr, name, photo FROM recipes") == [
        (1, "Curry", None)
    ]
    assert list(env.upload_path.iterdir()) == []


def test_recipe_with_the_same_number_and_name_during_a_run_without_photos_imports_nothing(
    env, monkeypatch
):
    """R1: a run without photos decides its message by the commit, not by the first recipe."""
    real_build = recipe_import.build_recipe
    calls = {"count": 0}

    async def build_then_store_the_same_recipe(session, nr, fields):
        calls["count"] += 1
        if calls["count"] == 1:
            # somebody stores the first planned recipe while the transaction runs
            with sqlite3.connect(env.database_path) as connection:
                connection.execute(
                    "INSERT INTO recipes (nr, name, name_key) VALUES (1, 'Curry', 'curry')"
                )
        return await real_build(session, nr, fields)

    monkeypatch.setattr(recipe_import, "build_recipe", build_then_store_the_same_recipe)
    content = [{"name": "Curry"}, {"name": "Bread"}]

    code, out, err = run_import(env, write=True, content=content)

    assert code != 0
    message = out + err
    assert "nothing was imported" in message.lower()
    assert "stored before the command stopped" not in message.lower()
    # only the recipe of the other person is stored
    assert rows(env.database_path, "SELECT nr, name FROM recipes") == [(1, "Curry")]
    assert not env.upload_path.exists() or list(env.upload_path.iterdir()) == []


def test_duplicate_positions_count_the_entries_of_the_file(env):
    before = state(env.database_path, env.upload_path)
    content = [
        {"name": "Käsekuchen"},  # 1: valid
        {"name": "Bad", "effort": 4},  # 2: invalid
        {"name": "käsekuchen"},  # 3: the name of entry 1
        {"name": " KÄSEKUCHEN "},  # 4: the name of entry 1
    ]

    code, out, err = run_import(env, content=content)

    assert code != 0
    message = out + err
    assert "Entry 2" in message  # the invalid entry is named
    assert "effort" in message
    # the double names are named by their positions in the file, 3 and 4
    assert "Entry 3" in message and "Entry 4" in message
    assert "the name is used 3 times" in message
    assert state(env.database_path, env.upload_path) == before


def test_real_ctrl_c_while_the_photos_are_processed_imports_nothing(env, monkeypatch):
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "a.jpg").write_bytes(jpeg_bytes((64, 64)))
    (env.source_photos / "b.jpg").write_bytes(jpeg_bytes((64, 64), (30, 30, 200)))
    real_make = recipe_import.make_versions
    calls = {"count": 0}

    def make_then_signal(data):
        calls["count"] += 1
        if calls["count"] == 1:
            signal.raise_signal(signal.SIGINT)  # the real Ctrl+C on the first photo
        return real_make(data)

    monkeypatch.setattr(recipe_import, "make_versions", make_then_signal)
    content = [
        {"name": "Curry", "photo_file": "a.jpg", "tags": ["Quick"]},
        {"name": "Bread", "photo_file": "b.jpg", "tags": ["Quick"]},
    ]

    code, out, err = run_import(env, write=True, content=content)

    assert code != 0
    assert "nothing was imported" in (out + err).lower()
    assert rows(env.database_path, "SELECT id FROM recipes") == []
    assert rows(env.database_path, "SELECT id FROM tags") == []
    assert not env.upload_path.exists() or list(env.upload_path.iterdir()) == []
    assert calls["count"] == 1  # the second photo was not processed


def test_real_ctrl_c_inside_the_transaction_imports_nothing(env, monkeypatch):
    env.source_photos.mkdir(parents=True)
    (env.source_photos / "a.jpg").write_bytes(jpeg_bytes((64, 64)))
    (env.source_photos / "b.jpg").write_bytes(jpeg_bytes((64, 64), (30, 30, 200)))
    real_build = recipe_import.build_recipe
    calls = {"count": 0}

    async def build_then_signal(session, nr, fields):
        calls["count"] += 1
        if calls["count"] == 2:
            # the real Ctrl+C at the SECOND recipe: the first one is already built
            signal.raise_signal(signal.SIGINT)
        return await real_build(session, nr, fields)

    monkeypatch.setattr(recipe_import, "build_recipe", build_then_signal)
    content = [
        {"name": "Curry", "photo_file": "a.jpg", "tags": ["Quick"]},
        {"name": "Bread", "photo_file": "b.jpg", "tags": ["Quick"]},
    ]

    code, out, err = run_import(env, write=True, content=content)

    assert code != 0
    assert "nothing was imported" in (out + err).lower()
    assert rows(env.database_path, "SELECT id FROM recipes") == []
    assert rows(env.database_path, "SELECT id FROM tags") == []
    assert list(env.upload_path.iterdir()) == []  # the stored photo files are removed
