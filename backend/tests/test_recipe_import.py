"""The bulk import command (issue #48): reading, checking, planning and writing."""

import json
import sqlite3
import sys
import threading

import pytest

from app import cli
from app.core.config import settings
from app.db.migrate import run_migrations

# The API-comparison tests use the async `client` and `db_session` fixtures of conftest.
pytestmark = pytest.mark.anyio


class Env:
    """The temporary world of one import test: database, photo folder, file root."""

    def __init__(self, database_path, upload_path, root):
        self.database_path = database_path
        self.upload_path = upload_path
        self.root = root

    def write_json(self, content, name="collection.json"):
        """Write the import file; a str goes in as raw UTF-8 text, bytes as-is."""
        path = self.root / name
        if isinstance(content, bytes):
            path.write_bytes(content)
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
    path = env.write_json(content, name) if content is not None else env.root / name
    argv = ["import-recipes", str(path)]
    if write:
        argv.append("--write")
    real_out, real_err = sys.stdout, sys.stderr
    out_buf, err_buf = _Buf(), _Buf()
    box = {}

    def call():
        # The CLI opens its own event loop, so it runs outside the test loop (anyio).
        box["code"] = cli.main(argv)

    thread = threading.Thread(target=call)
    try:
        sys.stdout, sys.stderr = out_buf, err_buf
        thread.start()
    finally:
        thread.join()
        sys.stdout, sys.stderr = real_out, real_err
    return box["code"], out_buf.text, err_buf.text


VALID = {"name": "Curry", "effort": 2, "servings": 4}


# --- 2.1 reading the file -------------------------------------------------


def test_missing_file_names_it_and_writes_nothing(env):
    before = state(env.database_path, env.upload_path)

    code, out, err = run_import(env, name="nope.json")

    assert code != 0
    assert "nope.json" in (out + err).lower()
    assert state(env.database_path, env.upload_path) == before


def test_broken_json_stops_with_the_reason(env):
    before = state(env.database_path, env.upload_path)
    path = env.write_json('{"name": "Curry"', name="collection.json")

    code, out, err = run_import(env)

    assert code != 0
    assert "collection.json" in (out + err)
    assert state(env.database_path, env.upload_path) == before


def test_file_that_is_not_utf8_stops(env):
    before = state(env.database_path, env.upload_path)
    path = env.root / "collection.json"
    path.write_bytes(b'\xff\xfe[{"name": "Curry"}]')

    code, out, err = run_import(env)

    assert code != 0
    assert "collection.json" in (out + err)
    assert state(env.database_path, env.upload_path) == before


def test_json_object_instead_of_a_list_stops(env):
    before = state(env.database_path, env.upload_path)

    code, out, err = run_import(env, content={"recipes": []})

    assert code != 0
    assert "collection.json" in (out + err)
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

import types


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
