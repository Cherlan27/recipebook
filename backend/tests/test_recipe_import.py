"""The bulk import command (issue #48): reading, checking, planning and writing."""

import json
import sqlite3
import sys

import pytest

from app import cli
from app.core.config import settings
from app.db.migrate import run_migrations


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
    try:
        sys.stdout, sys.stderr = out_buf, err_buf
        code = cli.main(argv)
    finally:
        sys.stdout, sys.stderr = real_out, real_err
    return code, out_buf.text, err_buf.text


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