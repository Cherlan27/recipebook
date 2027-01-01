"""One-time import of a recipe collection from a JSON file (issue #48).

`import_recipes` reads the file, checks every entry, plans the import and, with
`write`, stores the recipes in one transaction. The command in `app/cli.py` only
parses the arguments and prints the result.
"""

import asyncio
import json
import sqlite3
from dataclasses import dataclass, field
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import settings
from app.db.recipe_store import build_recipe
from app.db.session import create_engine_with_foreign_keys
from app.models import Recipe, Tag
from app.models.normalize import search_key
from app.models.tag import normalize_tag_name
from app.photos.images import (
    MAX_UPLOAD_BYTES,
    PhotoError,
    PhotoVersions,
    make_versions,
)
from app.photos.storage import delete_versions, new_token, write_versions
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

    problem = _photo_folder_problem(parsed, file_path.parent / "photos")
    if problem is not None:
        return ImportResult(1, stderr=problem)

    problem = _database_problem()
    if problem is not None:
        return ImportResult(1, stderr=problem)

    plan, new_tags = asyncio.run(_read_plan([recipe for _, recipe in parsed]))
    run = _Run(plan)
    # The photos are processed outside any event loop, and the transaction in its
    # own one: a real Ctrl+C raises KeyboardInterrupt at once, also inside the
    # transaction, and the one except below cleans up every way the run can stop
    # (design D4).
    try:
        _process_photos(run, file_path.parent / "photos", write)
        if write:
            # The photos are stored before this one transaction (design D3).
            asyncio.run(_store(run.plan))
            run.committed = True  # set directly after the commit, before anything else
    except BaseException as exc:
        return _stopped(run, exc)
    return ImportResult(0, stdout=_report(run, new_tags, write))


def _photo_folder_problem(
    parsed: list[tuple[int, ImportedRecipe]], photos_dir: Path
) -> str | None:
    """The folder `photos` next to the file is fixed (design D6).

    When entries name photos and the whole folder is missing, this is a wrong copy
    and the command stops; a single missing photo is a report, not a stop.
    """
    if not any(entry.photo_file for _, entry in parsed):
        return None
    if not photos_dir.is_dir():
        return f"Cannot import: the photo folder {photos_dir} does not exist."
    folder = photos_dir.resolve()
    for position, entry in parsed:
        if entry.photo_file is None:
            continue
        candidate = (photos_dir / entry.photo_file).resolve()
        if not candidate.is_relative_to(folder):
            return (
                f'Entry {position} ("{entry.name}"): photo_file: '
                "the file leads out of the photo folder."
            )
    return None


@dataclass
class _Planned:
    """One entry of the file in the plan: its number, or None when it is skipped."""

    recipe: ImportedRecipe
    nr: int | None = None
    token: str | None = None  # the photo files written for it in this run


@dataclass
class _Run:
    """The state of one run: the plan, the photo problems and the tokens of this run."""

    plan: list[_Planned]
    problems: list[tuple[_Planned, str]] = field(default_factory=list)
    tokens: list[str] = field(default_factory=list)
    committed: bool = False  # set directly after the commit of `_store` succeeded


async def _read_plan(
    entries: list[ImportedRecipe],
) -> tuple[list[_Planned], list[str]]:
    """Read the database and build the plan (design D1: the import has its own engine)."""
    engine = create_engine_with_foreign_keys(settings.database_url)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as session:
            existing_keys = set((await session.scalars(select(Recipe.name_key))).all())
            highest = await session.scalar(select(func.max(Recipe.nr))) or 0
            existing_tags = {tag.name_key: tag for tag in (await session.scalars(select(Tag))).all()}
    finally:
        await engine.dispose()
    plan = _plan(entries, existing_keys, highest)
    return plan, _new_tags(plan, existing_tags)


def _stopped(run: _Run, exc: BaseException) -> ImportResult:
    """The answer when the run stops: the database tells whether the import was stored.

    The transaction is all or nothing, so one question is enough: does any recipe
    refer to a token of this run? A token is random, so a match proves that this
    run was stored; then all files stay. Otherwise every file of the run goes.
    A run without photos decides by the flag set right after the commit
    (design D4).
    """
    if run.tokens:
        stored = _stored_after_stop(run)
        if stored:
            return ImportResult(
                1,
                stderr="The import was stored before the command stopped; the photo files stay.",
            )
        if stored is None:
            return ImportResult(
                1,
                stderr="The command stopped, but the database could not be read; "
                "the photo files of this run stay.",
            )
    elif run.committed:
        return ImportResult(
            1, stderr="The import was stored before the command stopped; the photo files stay."
        )
    for token in run.tokens:
        delete_versions(token)
    if isinstance(exc, (KeyboardInterrupt, asyncio.CancelledError)):
        return ImportResult(1, stderr="Stopped. Nothing was imported.")
    if isinstance(exc, IntegrityError):
        # The one failure the design plans for (D3): a unique constraint stopped it.
        return ImportResult(
            1,
            stderr=(
                "A recipe was created while the photos were processed. "
                "Nothing was imported; run the command again."
            ),
        )
    # Other database errors: only the short reason of the driver, never the SQL
    # statement or the values of the recipes (R4).
    return ImportResult(1, stderr=f"Nothing was imported: {getattr(exc, 'orig', exc)}")


def _stored_after_stop(run: _Run) -> bool | None:
    """Does any recipe refer to a token of this run? None if the database is unreadable.

    A token is random, so a match in `recipes.photo` proves that this run was
    stored; a number and a name of another recipe prove nothing.
    """
    try:
        connection = sqlite3.connect(settings.database_path)
        try:
            placeholders = ", ".join("?" for _ in run.tokens)
            row = connection.execute(
                f"SELECT 1 FROM recipes WHERE photo IN ({placeholders}) LIMIT 1",
                run.tokens,
            ).fetchone()
        finally:
            connection.close()
    except sqlite3.Error:
        return None
    return row is not None


def _process_photos(run: _Run, photos_dir: Path, write: bool) -> None:
    """Process the photos one at a time, in the dry run and in the import (design D5).

    A photo that cannot be used is a report; its recipe is created without it.
    The photo of a skipped entry is not processed. In the write run every stored
    file is noted by its token before it is written (design D4).
    """
    for planned in run.plan:
        if planned.nr is None or planned.recipe.photo_file is None:
            continue
        versions, problem = _read_photo(photos_dir, planned.recipe.photo_file)
        if problem is not None:
            run.problems.append((planned, problem))
        elif write:
            token = new_token()
            run.tokens.append(token)  # noted before the file is written (design D4)
            planned.token = token
            write_versions(token, versions)


def _read_photo(
    photos_dir: Path, photo_file: str
) -> tuple[PhotoVersions | None, str | None]:
    """Read and process one photo like an upload; answer the versions or the reason.

    The size is checked before the file is read (design D5).
    """
    path = photos_dir / photo_file
    try:
        size = path.stat().st_size
    except FileNotFoundError:
        return None, "the file is missing"
    except OSError as exc:
        return None, f"the file cannot be read ({exc})"
    if size > MAX_UPLOAD_BYTES:
        return None, "the photo is too large, at most 15 MB"
    try:
        data = path.read_bytes()
    except OSError as exc:
        return None, f"the file cannot be read ({exc})"
    try:
        return make_versions(data), None
    except PhotoError as exc:
        return None, str(exc)


async def _store(plan: list[_Planned]) -> None:
    """Create every planned recipe with its tags and photo tokens in this one transaction."""
    engine = create_engine_with_foreign_keys(settings.database_url)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as session:
            for planned in plan:
                if planned.nr is None:
                    continue
                recipe = await build_recipe(session, planned.nr, planned.recipe)
                recipe.photo = planned.token
                session.add(recipe)
            await session.commit()
    finally:
        await engine.dispose()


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


def _report(run: _Run, new_tags: list[str], write: bool) -> str:
    """The report of the dry run and of the import; both name the same things (spec)."""
    plan = run.plan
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
    if run.problems:
        lines.append("Photo problems:")
        lines.extend(
            f"  {planned.recipe.name} ({planned.recipe.photo_file}): {reason}"
            for planned, reason in run.problems
        )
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


def _check_entries(entries: list) -> tuple[list[tuple[int, ImportedRecipe]], list[str]]:
    """Check every entry before anything else (design D2, D7); collect all problems.

    Each parsed entry keeps its position in the file, so every message names the
    right entry even when earlier entries are invalid.
    """
    parsed: list[tuple[int, ImportedRecipe]] = []
    problems: list[str] = []
    for position, entry in enumerate(entries, 1):
        if not isinstance(entry, dict):
            problems.append(f"Entry {position}: not a recipe.")
            continue
        try:
            parsed.append((position, ImportedRecipe.model_validate(entry)))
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


def _duplicate_problems(parsed: list[tuple[int, ImportedRecipe]]) -> list[str]:
    """The same name twice in the file is an error, compared like the search (design D7)."""
    positions: dict[str, list[tuple[int, str]]] = {}
    for position, recipe in parsed:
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