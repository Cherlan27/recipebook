"""Operator commands (design D7, ADR-13; the import is issue #48).

    python -m app.cli add-user <username>
    python -m app.cli set-password <username>
    python -m app.cli block <username>
    python -m app.cli unblock <username>
    python -m app.cli import-recipes <file> [--write]

Passwords are asked with getpass, never taken as arguments. The command uses the
application's database settings; a new password and blocking end all sessions of
the account, so a blocked or re-passworded person is out at once. The import is a
dry run without `--write`; its reading, checking and writing live in
`app/recipe_import.py`, here only the arguments are parsed and the result printed.
"""

import argparse
import getpass
import sqlite3
import sys
from pathlib import Path

from app.auth.passwords import hash_password
from app.core.config import settings
from app.models.normalize import search_key

MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128
MAX_USERNAME_LENGTH = 50

_MISSING_TABLE_MESSAGE = (
    "The database has no accounts yet. Start the application once first, "
    "then run this command again."
)


def _fail(message: str) -> int:
    print(message, file=sys.stderr)
    return 1


def _open_database() -> sqlite3.Connection:
    """Connect to the application database; a missing table is D7's start message."""
    connection = sqlite3.connect(settings.database_path)
    try:
        connection.execute("SELECT 1 FROM users LIMIT 1").fetchone()
    except sqlite3.OperationalError:
        connection.close()
        raise _MissingTable
    return connection


class _MissingTable(Exception):
    """Raised internally when the users table does not exist yet."""


def _find_user(connection: sqlite3.Connection, username: str) -> tuple[int, str] | None:
    row = connection.execute(
        "SELECT id, username FROM users WHERE username_key = ?", (search_key(username),)
    ).fetchone()
    return (row[0], row[1]) if row else None


def _ask_new_password() -> str | None:
    """Ask for a password twice without showing it; None when the input is invalid."""
    first = getpass.getpass("Password: ")
    if not MIN_PASSWORD_LENGTH <= len(first) <= MAX_PASSWORD_LENGTH:
        print(
            f"The password must have {MIN_PASSWORD_LENGTH} to {MAX_PASSWORD_LENGTH} characters.",
            file=sys.stderr,
        )
        return None
    if first != getpass.getpass("Password again: "):
        print("The two passwords are not the same.", file=sys.stderr)
        return None
    return first


def _add_user(connection: sqlite3.Connection, username: str) -> int:
    name = username.strip()
    if not 1 <= len(name) <= MAX_USERNAME_LENGTH:
        return _fail(f"The username must have 1 to {MAX_USERNAME_LENGTH} characters.")
    password = _ask_new_password()
    if password is None:
        return 1
    key = search_key(name)
    if connection.execute("SELECT 1 FROM users WHERE username_key = ?", (key,)).fetchone():
        return _fail(f'The username "{name}" is already used.')
    connection.execute(
        "INSERT INTO users (username, username_key, password_hash, blocked) VALUES (?, ?, ?, 0)",
        (name, key, hash_password(password)),
    )
    connection.commit()
    print(f'Added the account "{name}".')
    return 0


def _set_password(connection: sqlite3.Connection, user_id: int, username: str) -> int:
    password = _ask_new_password()
    if password is None:
        return 1
    connection.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(password), user_id)
    )
    # A new password ends all sessions, so nobody keeps an old login (spec user-auth).
    connection.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
    connection.commit()
    print(f'Set a new password for "{username}".')
    return 0


def _set_blocked(connection: sqlite3.Connection, user_id: int, username: str, blocked: bool) -> int:
    connection.execute("UPDATE users SET blocked = ? WHERE id = ?", (int(blocked), user_id))
    if blocked:
        # Blocking ends all sessions; unblocking does not bring them back.
        connection.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
    connection.commit()
    print(f'{"Blocked" if blocked else "Unblocked"} the account "{username}".')
    return 0


def _import_recipes(file: str, write: bool) -> int:
    from app.recipe_import import import_recipes

    result = import_recipes(Path(file), write=write)
    if result.stdout:
        print(result.stdout)
    if result.stderr:
        print(result.stderr, file=sys.stderr)
    return result.exit_code


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("add-user", "set-password", "block", "unblock"):
        commands.add_parser(name).add_argument("username")
    import_command = commands.add_parser("import-recipes")
    import_command.add_argument("file")
    import_command.add_argument("--write", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)

    if args.command == "import-recipes":
        return _import_recipes(args.file, args.write)

    try:
        connection = _open_database()
    except _MissingTable:
        return _fail(_MISSING_TABLE_MESSAGE)

    try:
        if args.command == "add-user":
            return _add_user(connection, args.username)
        user = _find_user(connection, args.username)
        if user is None:
            return _fail(f'The account "{args.username.strip()}" does not exist.')
        user_id, username = user
        if args.command == "set-password":
            return _set_password(connection, user_id, username)
        return _set_blocked(connection, user_id, username, args.command == "block")
    finally:
        connection.close()


if __name__ == "__main__":
    raise SystemExit(main())