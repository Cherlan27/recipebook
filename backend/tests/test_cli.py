import sqlite3

import pytest

from app import cli
from app.core.config import settings
from app.db.migrate import run_migrations


@pytest.fixture
def cli_db(tmp_path, monkeypatch):
    """An application database in a temporary file, as the CLI would find it."""
    database_path = tmp_path / "app.db"
    run_migrations(database_path)
    monkeypatch.setattr(settings, "database_path", database_path)
    return database_path


def rows(database_path, query):
    with sqlite3.connect(database_path) as connection:
        return connection.execute(query).fetchall()


def run_cli(monkeypatch, argv, passwords):
    """Call the CLI with the given arguments; `passwords` are the getpass answers."""
    answers = iter(passwords)
    monkeypatch.setattr(cli.getpass, "getpass", lambda prompt="Password: ": next(answers))
    return cli.main(argv)


def test_add_user_stores_an_argon2_hash(cli_db, monkeypatch, capsys):
    exit_code = run_cli(monkeypatch, ["add-user", "  Anna  "], ["long-enough-pw", "long-enough-pw"])

    assert exit_code == 0
    users = rows(cli_db, "SELECT username, username_key, password_hash, blocked FROM users")
    assert len(users) == 1
    username, username_key, password_hash, blocked = users[0]
    assert username == "Anna"  # stored trimmed, as entered
    assert username_key == "anna"
    assert password_hash.startswith("$argon2id$")
    assert "long-enough-pw" not in password_hash
    assert blocked == 0


def test_add_user_with_used_username_names_the_conflict(cli_db, monkeypatch, capsys):
    run_cli(monkeypatch, ["add-user", "Anna"], ["long-enough-pw", "long-enough-pw"])
    capsys.readouterr()

    exit_code = run_cli(monkeypatch, ["add-user", "anna"], ["long-enough-pw", "long-enough-pw"])
    out = capsys.readouterr()

    assert exit_code != 0
    assert "already" in (out.out + out.err).lower()
    assert len(rows(cli_db, "SELECT id FROM users")) == 1


@pytest.mark.parametrize(
    "passwords",
    [
        ["first-password-12", "second-password-12"],  # the two differ
        ["short123"],  # fewer than 12 characters, asked once
        ["x" * 129],  # more than 128 characters, asked once
    ],
)
def test_add_user_with_invalid_password_input_adds_nothing(cli_db, monkeypatch, passwords):
    exit_code = run_cli(monkeypatch, ["add-user", "Anna"], passwords)

    assert exit_code != 0
    assert rows(cli_db, "SELECT id FROM users") == []


@pytest.mark.parametrize("username", ["", "   ", "x" * 51])
def test_add_user_with_invalid_username_adds_nothing(cli_db, monkeypatch, username):
    exit_code = run_cli(monkeypatch, ["add-user", username], [])

    assert exit_code != 0
    assert rows(cli_db, "SELECT id FROM users") == []


@pytest.mark.parametrize("command", ["set-password", "block", "unblock"])
def test_command_for_unknown_account_names_it_and_changes_nothing(cli_db, monkeypatch, command):
    answers = ["another-long-pw", "another-long-pw"] if command == "set-password" else []
    exit_code = run_cli(monkeypatch, [command, "ghost"], answers)

    assert exit_code != 0
    assert rows(cli_db, "SELECT id FROM users") == []


def test_missing_table_says_to_start_the_application_first(tmp_path, monkeypatch, capsys):
    database_path = tmp_path / "empty.db"  # never migrated, so no users table
    monkeypatch.setattr(settings, "database_path", database_path)

    exit_code = run_cli(monkeypatch, ["add-user", "Anna"], ["long-enough-pw"])

    assert exit_code == 1
    assert "start the application once first" in capsys.readouterr().err.lower()