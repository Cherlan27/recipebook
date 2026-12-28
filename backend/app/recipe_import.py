"""One-time import of a recipe collection from a JSON file (issue #48).

`import_recipes` reads the file, checks every entry, plans the import and, with
`write`, stores the recipes in one transaction. The command in `app/cli.py` only
parses the arguments and prints the result.
"""

import asyncio
import json
import sqlite3
from dataclasses import dataclass
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import settings
from app.db.session import create_engine_with_foreign_keys
from app.db.recipe_store import build_recipe
from app.models import Recipe, Tag
from app.models.normalize import search_key
from app.models.tag import normalize_tag_name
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

    return asyncio.run(_run(parsed, write))


@dataclass
class _Planned:
    """One entry of the file in the plan: its number, or None when it is skipped."""

    recipe: ImportedRecipe
    nr: int | None = None


async def _run(entries: list[ImportedRecipe], write: bool) -> ImportResult:
    """Plan against the database and report; the import writes from here (design D1)."""
    engine = create_engine_with_foreign_keys(settings.database_url)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as session:
            existing_keys = set((await session.scalars(select(Recipe.name_key))).all())
            highest = await session.scalar(select(func.max(Recipe.nr))) or 0
            existing_tags = {tag.name_key: tag for tag in (await session.scalars(select(Tag))).all()}
            plan = _plan(entries, existing_keys, highest)
            new_tags = _new_tags(plan, existing_tags)
            if write:
                # The photos are stored before this transaction (design D3, task 5.3).
                await _store(session, plan)
            return ImportResult(0, stdout=_report(plan, new_tags, write))
    finally:
        await engine.dispose()


async def _store(session, plan: list[_Planned]) -> None:
    """Create every planned recipe with its tags in this one transaction (design D3)."""
    for planned in plan:
        if planned.nr is None:
            continue
        session.add(await build_recipe(session, planned.nr, planned.recipe))
    await session.commit()


def _plan(
    entries: list[ImportedRecipe], existing_keys: set[str], highest_nr: int
) -> list[_Planned]:
    """Numbers continue after the highest one, in the order of the file; a name that
    exists is skipped and uses no number (spec 'New recipes get the next numbers')."""
    plan = []
    next_nr = highest_nr + 1
    for recipe in entries:
        if search_key(recipe.name) in existing_keys:
            plan.append(_Planned(recipe))
            continue
        plan.append(_Planned(recipe, next_nr))
        next_nr += 1
    return plan


def _new_tags(plan: list[_Planned], existing_tags: dict[str, Tag]) -> list[str]:
    """The display names of the tags the import creates, once each, in first use."""
    names: dict[str, str] = {}
    for planned in plan:
        if planned.nr is None:
            continue
        for raw in planned.recipe.tags:
            if not raw.strip():
                continue
            name, key = normalize_tag_name(raw)
            if key not in existing_tags:
                names.setdefault(key, name)
    return list(names.values())


def _report(plan: list[_Planned], new_tags: list[str], write: bool) -> str:
    """The report of the dry run and of the import; both name the same things (spec)."""
    to_create = [p for p in plan if p.nr is not None]
    skipped = [p for p in plan if p.nr is None]
    lines: list[str] = []
    if write:
        lines.append(f"Imported {len(to_create)} recipe(s).")
    else:
        lines.append("Dry run: nothing was written.")
    lines.append("")
    if to_create:
        verb = "created" if write else "to create"
        lines.append(f"Recipes {verb} ({len(to_create)}):")
        lines.extend(f"  {p.nr}. {p.recipe.name}" for p in to_create)
        lines.append("")
    else:
        lines.append("Nothing to create.")
        lines.append("")
    if skipped:
        lines.append("Skipped, the name already exists:")
        lines.extend(f"  {p.recipe.name}" for p in skipped)
        lines.append("")
    if new_tags:
        lines.append("New tags:")
        lines.extend(f"  {name}" for name in new_tags)
        lines.append("")
    if not write:
        lines.append("Run the command with --write to import.")
    return "\n".join(lines)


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