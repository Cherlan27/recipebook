import sqlite3
from pathlib import Path

import pytest
from alembic import command
from alembic.script import ScriptDirectory

from app.db.migrate import DEFAULT_SCRIPT_LOCATION, build_config, current_revision, run_migrations


def real_head() -> str:
    config = build_config(Path("unused.db"), DEFAULT_SCRIPT_LOCATION)
    return ScriptDirectory.from_config(config).get_current_head()


def dump(database_path: Path, query: str) -> list[tuple]:
    with sqlite3.connect(database_path) as connection:
        return connection.execute(query).fetchall()


def test_restart_keeps_recipes_tags_and_links(tmp_path):
    database_path = tmp_path / "app.db"
    run_migrations(database_path)
    with sqlite3.connect(database_path) as connection:
        connection.execute("INSERT INTO recipes (nr, name, name_key, ingredients) VALUES (1, 'Soup', 'soup', 'water\nsalt')")
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
    tables = ("recipes", "tags", "recipe_tags")
    before = {table: dump(database_path, f"SELECT * FROM {table}") for table in tables}

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    assert {table: dump(database_path, f"SELECT * FROM {table}") for table in tables} == before
    assert before["recipe_tags"] == [(1, 1)]
    assert not list(tmp_path.glob("app.db.bak-*"))


def test_unversioned_database_with_data_is_upgraded_and_backed_up(tmp_path):
    database_path = tmp_path / "app.db"
    with sqlite3.connect(database_path) as connection:
        connection.execute("CREATE TABLE legacy (id INTEGER PRIMARY KEY, note TEXT)")
        connection.executemany("INSERT INTO legacy (note) VALUES (?)", [("a",), ("b",)])
    legacy_rows = dump(database_path, "SELECT * FROM legacy")

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    assert dump(database_path, "SELECT * FROM legacy") == legacy_rows
    assert dump(database_path, "SELECT name FROM sqlite_master WHERE name = 'recipes'") == [("recipes",)]
    backup = tmp_path / "app.db.bak-base"
    assert dump(backup, "SELECT * FROM legacy") == legacy_rows


def test_upgrade_fills_the_search_key_of_existing_recipes(tmp_path):
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "cb26ca69d256")
    with sqlite3.connect(database_path) as connection:
        connection.executemany("INSERT INTO recipes (nr, name) VALUES (?, ?)", [(1, "Käsespätzle"), (2, "Lentil soup")])
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
    other_fields = "SELECT id, nr, name, effort, time_minutes, servings, ingredients, steps, created_at, updated_at"
    before = dump(database_path, f"{other_fields} FROM recipes ORDER BY nr")

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    columns = dump(database_path, "PRAGMA table_info(recipes)")
    key_columns = [row for row in columns if row[1] == "name_key"]
    assert len(key_columns) == 1 and key_columns[0][3] == 1  # exactly one, NOT NULL
    assert dump(database_path, "SELECT name_key FROM recipes ORDER BY nr") == [
        ("käsespätzle",),
        ("lentil soup",),
    ]
    assert dump(database_path, f"{other_fields} FROM recipes ORDER BY nr") == before
    assert dump(database_path, "SELECT * FROM recipe_tags") == [(1, 1)]


def test_upgrade_replaces_kid_friendly_with_empty_kids_favorite(tmp_path):
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "aee96801fd95")
    with sqlite3.connect(database_path) as connection:
        connection.executemany(
            "INSERT INTO recipes (nr, name, effort, time_minutes, servings, kid_friendly, ingredients, steps)"
            " VALUES (?, ?, 2, 30, 4, ?, 'water', 'boil')",
            [(1, "Soup", "yes"), (2, "Curry", "with_adjustments"), (3, "Liver", "no"), (4, "Plain", None)],
        )
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
    other_fields = "SELECT id, nr, name, effort, time_minutes, servings, ingredients, steps, created_at, updated_at"
    before = dump(database_path, f"{other_fields} FROM recipes ORDER BY nr")

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    columns = [row[1] for row in dump(database_path, "PRAGMA table_info(recipes)")]
    assert "kid_friendly" not in columns
    assert dump(database_path, "SELECT kids_favorite FROM recipes ORDER BY nr") == [(None,)] * 4
    assert dump(database_path, f"{other_fields} FROM recipes ORDER BY nr") == before
    assert dump(database_path, "SELECT * FROM recipe_tags") == [(1, 1)]
    assert (tmp_path / "app.db.bak-aee96801fd95").exists()
    for column, value in (("kids_favorite", 11), ("effort", 4)):
        with sqlite3.connect(database_path) as connection, pytest.raises(sqlite3.IntegrityError):
            connection.execute(f"INSERT INTO recipes (nr, name, {column}) VALUES (9, 'Bad', {value})")


def test_upgrade_adds_plan_table_and_keeps_data(tmp_path):
    # Scenario "Upgrade of a database with recipes" (meal-plan-api spec): a database of
    # the previous release keeps recipes, tags and accounts; the plan table is new and empty.
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "01933355f288")
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO recipes (nr, name, name_key, ingredients, steps)"
            " VALUES (1, 'Soup', 'soup', 'water\nsalt', 'boil')"
        )
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
        connection.execute(
            "INSERT INTO users (username, username_key, password_hash, blocked)"
            " VALUES ('Anna', 'anna', 'fixture-hash-no-login', 0)"
        )
    recipe_fields = "SELECT id, nr, name, name_key, effort, time_minutes, servings, ingredients, steps, created_at, updated_at"
    before = {
        "recipes": dump(database_path, f"{recipe_fields} FROM recipes"),
        "tags": dump(database_path, "SELECT id, name, name_key FROM tags"),
        "recipe_tags": dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags"),
        "users": dump(database_path, "SELECT id, username, username_key, blocked FROM users"),
    }

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    assert dump(database_path, f"{recipe_fields} FROM recipes") == before["recipes"]
    assert dump(database_path, "SELECT id, name, name_key FROM tags") == before["tags"]
    assert dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags") == before["recipe_tags"]
    assert dump(database_path, "SELECT id, username, username_key, blocked FROM users") == before["users"]
    assert dump(database_path, "SELECT * FROM planned_recipes") == []


def test_upgrade_adds_account_tables_and_keeps_recipes(tmp_path):
    # Scenario "Upgrade of a database with recipes" (user-auth spec): a database of the
    # previous release keeps its recipes and tags, and users and sessions are new and empty.
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "425451216f53")
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO recipes (nr, name, name_key, ingredients, steps)"
            " VALUES (1, 'Soup', 'soup', 'water\nsalt', 'boil')"
        )
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
    recipe_fields = "SELECT id, nr, name, name_key, effort, time_minutes, servings, ingredients, steps, created_at, updated_at"
    before = {
        "recipes": dump(database_path, f"{recipe_fields} FROM recipes"),
        "tags": dump(database_path, "SELECT id, name, name_key FROM tags"),
        "recipe_tags": dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags"),
    }

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    tables = {row[0] for row in dump(database_path, "SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert {"users", "sessions"} <= tables
    assert dump(database_path, "SELECT * FROM users") == []
    assert dump(database_path, "SELECT * FROM sessions") == []
    assert dump(database_path, f"{recipe_fields} FROM recipes") == before["recipes"]
    assert dump(database_path, "SELECT id, name, name_key FROM tags") == before["tags"]
    assert dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags") == before["recipe_tags"]

def test_downgrade_removes_the_meal_prep_column_and_keeps_data(tmp_path):
    # The downgrade of 2ec518c7d3ea: a database with meal_prep values goes back to
    # 12d02f7de535; the recipes and the tag link keep their values, the column is
    # gone, and the other rules still hold.
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "2ec518c7d3ea")
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO recipes (nr, name, name_key, meal_prep) VALUES (1, 'Soup', 'soup', 1)"
        )
        connection.execute("INSERT INTO recipes (nr, name, name_key) VALUES (2, 'Curry', 'curry')")
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
    recipe_fields = "SELECT id, nr, name, name_key, effort, time_minutes, servings, ingredients, steps, photo, source_url, created_at, updated_at"
    before = dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr")

    command.downgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "12d02f7de535")

    columns = [row[1] for row in dump(database_path, "PRAGMA table_info(recipes)")]
    assert "meal_prep" not in columns
    assert dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr") == before
    assert [row[0] for row in before] == [1, 2]
    assert dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags") == [(1, 1)]
    assert dump(database_path, "SELECT id, name, name_key FROM tags") == [(1, "Quick", "quick")]
    for column, value in (("effort", 4), ("kids_favorite", 11)):
        with sqlite3.connect(database_path) as connection, pytest.raises(sqlite3.IntegrityError):
            connection.execute(f"INSERT INTO recipes (nr, name, {column}) VALUES (9, 'Bad', {value})")


def test_upgrade_adds_the_meal_prep_column_and_keeps_data(tmp_path):
    # Scenario "Upgrade of a database without meal prep" (recipe-data-model spec): a
    # database of the previous revision keeps its recipes, one with a tag, a photo
    # name, a source and a planned day; both recipes get meal_prep no.
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "12d02f7de535")
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO recipes (nr, name, name_key, ingredients, photo, source_url)"
            " VALUES (1, 'Soup', 'soup', 'water', 'abc123', 'https://www.example.com/soup')"
        )
        connection.execute("INSERT INTO recipes (nr, name, name_key, ingredients) VALUES (2, 'Curry', 'curry', 'rice')")
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
        connection.execute(
            "INSERT INTO planned_recipes (date, recipe_id, recipe_name)"
            " VALUES ('2026-12-29', 1, 'Soup')"
        )
    recipe_fields = "SELECT id, nr, name, name_key, effort, time_minutes, servings, ingredients, steps, photo, source_url, created_at, updated_at"
    before = {
        "recipes": dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr"),
        "tags": dump(database_path, "SELECT id, name, name_key FROM tags"),
        "recipe_tags": dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags"),
        "planned_recipes": dump(
            database_path, "SELECT id, date, recipe_id, recipe_name FROM planned_recipes"
        ),
    }

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    assert dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr") == before["recipes"]
    assert dump(database_path, "SELECT id, name, name_key FROM tags") == before["tags"]
    assert dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags") == before["recipe_tags"]
    assert dump(
        database_path, "SELECT id, date, recipe_id, recipe_name FROM planned_recipes"
    ) == before["planned_recipes"]
    assert dump(database_path, "SELECT meal_prep FROM recipes ORDER BY nr") == [(0,), (0,)]
    for column, value in (("effort", 4), ("kids_favorite", 11)):
        with sqlite3.connect(database_path) as connection, pytest.raises(sqlite3.IntegrityError):
            connection.execute(f"INSERT INTO recipes (nr, name, {column}) VALUES (9, 'Bad', {value})")


def test_upgrade_adds_the_source_url_column_and_keeps_data(tmp_path):
    # Scenario "Upgrade of a database without sources" (recipe-data-model spec): a database
    # of the previous release keeps its recipes with tags, photo name and planned day,
    # all without a source.
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "4d90e8534817")
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO recipes (nr, name, name_key, ingredients, photo)"
            " VALUES (1, 'Soup', 'soup', 'water', 'abc123')"
        )
        connection.execute("INSERT INTO recipes (nr, name, name_key, ingredients) VALUES (2, 'Curry', 'curry', 'rice')")
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
        connection.execute(
            "INSERT INTO planned_recipes (date, recipe_id, recipe_name)"
            " VALUES ('2026-12-23', 1, 'Soup')"
        )
    recipe_fields = "SELECT id, nr, name, name_key, effort, time_minutes, servings, ingredients, steps, photo, created_at, updated_at"
    before = {
        "recipes": dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr"),
        "tags": dump(database_path, "SELECT id, name, name_key FROM tags"),
        "recipe_tags": dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags"),
        "planned_recipes": dump(
            database_path, "SELECT id, date, recipe_id, recipe_name FROM planned_recipes"
        ),
    }

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    assert dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr") == before["recipes"]
    assert dump(database_path, "SELECT id, name, name_key FROM tags") == before["tags"]
    assert dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags") == before["recipe_tags"]
    assert dump(
        database_path, "SELECT id, date, recipe_id, recipe_name FROM planned_recipes"
    ) == before["planned_recipes"]
    assert dump(database_path, "SELECT source_url FROM recipes ORDER BY nr") == [(None,), (None,)]


def test_upgrade_adds_the_photo_column_and_keeps_data(tmp_path):
    # Scenario "Upgrade of a database with recipes" (recipe-data-model spec): a database
    # of the previous release keeps recipes, tags and planned recipes, all without a photo.
    database_path = tmp_path / "app.db"
    command.upgrade(build_config(database_path, DEFAULT_SCRIPT_LOCATION), "59ff376d48b9")
    with sqlite3.connect(database_path) as connection:
        connection.execute("INSERT INTO recipes (nr, name, name_key, ingredients) VALUES (1, 'Soup', 'soup', 'water')")
        connection.execute("INSERT INTO recipes (nr, name, name_key, ingredients) VALUES (2, 'Curry', 'curry', 'rice')")
        connection.execute("INSERT INTO tags (name, name_key) VALUES ('Quick', 'quick')")
        connection.execute("INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1)")
        connection.execute(
            "INSERT INTO planned_recipes (date, recipe_id, recipe_name)"
            " VALUES ('2026-12-23', 1, 'Soup')"
        )
    recipe_fields = "SELECT id, nr, name, name_key, effort, time_minutes, servings, ingredients, steps, created_at, updated_at"
    before = {
        "recipes": dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr"),
        "tags": dump(database_path, "SELECT id, name, name_key FROM tags"),
        "recipe_tags": dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags"),
        "planned_recipes": dump(database_path, "SELECT id, date, recipe_id, recipe_name FROM planned_recipes"),
    }

    run_migrations(database_path)

    assert current_revision(database_path) == real_head()
    columns = [row[1] for row in dump(database_path, "PRAGMA table_info(recipes)")]
    assert "photo" in columns
    assert dump(database_path, f"{recipe_fields} FROM recipes ORDER BY nr") == before["recipes"]
    assert dump(database_path, "SELECT id, name, name_key FROM tags") == before["tags"]
    assert dump(database_path, "SELECT recipe_id, tag_id FROM recipe_tags") == before["recipe_tags"]
    assert dump(database_path, "SELECT id, date, recipe_id, recipe_name FROM planned_recipes") == before["planned_recipes"]
    assert dump(database_path, "SELECT photo FROM recipes ORDER BY nr") == [(None,), (None,)]
