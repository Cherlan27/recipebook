"""One-time import of a recipe collection from a JSON file (issue #48).

`import_recipes` reads the file, checks every entry, plans the import and, with
`write`, stores the recipes in one transaction. The command in `app/cli.py` only
parses the arguments and prints the result.
"""

import json
import sqlite3
from dataclasses import dataclass
from pathlib import Path

from pydantic import ValidationError

from app.core.config import settings
from app.models.normalize import search_key
from app.schemas import ImportedRecipe

_START_FIRST_MESSAGE = (
    "The database has no recipes yet. Start the application once first, "
    "then run this command again."
)


@dataclass(frozen=True)
class ImportResult:
    """What the command prints and answers: exit code 0 for a dry run and an import."""

    exit_code: int
    stdout: str = ""
    stderr: str = ""


def import_recipes(file_path: Path, write: bool) -> ImportResult:
    """Run the import; nothing is written unless `write` is set (design D1)."""
    entries, problem = _read_entries(file_path)
    if problem is not None:
        return ImportResult(1, stderr=problem)

    parsed, problems = _check_entries(entries)
    if problems:
        return ImportResult(1, stderr="\n".join(problems))

    problem = _database_problem()
    if problem is not None:
        return ImportResult(1, stderr=problem)

    # The plan, the dry run and the write follow in the tasks 3.1 to 5.3.
    return ImportResult(0)


def _read_entries(file_path: Path) -> tuple[list | None, str | None]:
    """Read the import file; answer the entry list or the message that stops the command."""
    try:
        text = file_path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None, f"Cannot import: the file {file_path} does not exist."
    except UnicodeDecodeError:
        return None, f"Cannot import: the file {file_path} is not UTF-8 text."
    except OSError as exc:
        return None, f"Cannot import the file {file_path}: {exc}"
    try:
        entries = json.loads(text)
    except json.JSONDecodeError as exc:
        return None, f"Cannot import: the file {file_path} is not valid JSON ({exc.msg})."
    if not isinstance(entries, list):
        return None, f"Cannot import: the file {file_path} must contain a list of recipes."
    return entries, None


def _check_entries(entries: list) -> tuple[list[ImportedRecipe], list[str]]:
    """Check every entry before anything else (design D2, D7); collect all problems."""
    parsed: list[ImportedRecipe] = []
    problems: list[str] = []
    for position, entry in enumerate(entries, 1):
        if not isinstance(entry, dict):
            problems.append(f"Entry {position}: not a recipe.")
            continue
        try:
            parsed.append(ImportedRecipe.model_validate(entry))
        except ValidationError as exc:
            problems.extend(_entry_problems(position, entry, exc))
    problems.extend(_duplicate_problems(parsed))
    return parsed, problems


def _entry_label(position: int, entry: dict) -> str:
    name = entry.get("name")
    if isinstance(name, str) and name.strip():
        return f'Entry {position} ("{name.strip()}")'
    return f"Entry {position}"


def _entry_problems(position: int, entry: dict, exc: ValidationError) -> list[str]:
    label = _entry_label(position, entry)
    lines = []
    for error in exc.errors():
        field = ".".join(str(part) for part in error["loc"]) or "(entry)"
        lines.append(f"{label}: {field}: {error['msg']}")
    return lines


def _duplicate_problems(parsed: list[ImportedRecipe]) -> list[str]:
    """The same name twice in the file is an error, compared like the search (design D7)."""
    positions: dict[str, list[tuple[int, str]]] = {}
    for position, recipe in zip(range(1, len(parsed) + 1), parsed):
        positions.setdefault(search_key(recipe.name), []).append((position, recipe.name))
    lines = []
    for group in positions.values():
        if len(group) < 2:
            continue
        also = ", ".join(f"Entry {position}" for position, _ in group)
        for position, name in group:
            lines.append(
                f'Entry {position} ("{name}"): the name is used {len(group)} times '
                f"in the file ({also})."
            )
    return lines


def _database_problem() -> str | None:
    """The command needs the migrated database; it never creates it (design D1)."""
    path = settings.database_path
    if not path.exists():
        return _START_FIRST_MESSAGE
    try:
        connection = sqlite3.connect(path)
        try:
            connection.execute("SELECT 1 FROM recipes LIMIT 1").fetchone()
        finally:
            connection.close()
    except sqlite3.Error:
        return _START_FIRST_MESSAGE
    return None