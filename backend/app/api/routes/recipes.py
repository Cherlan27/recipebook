import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import NoReturn

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.exceptions import RequestValidationError
from sqlalchemy import exists, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import Recipe, Tag, recipe_tags
from app.models.normalize import search_key
from app.models.tag import normalize_tag_name
from app.schemas import RecipeDetail, RecipeList, RecipeWrite

router = APIRouter(prefix="/api/recipes")


# --- List filters (design D2-D4, ADR-12) ---

# param -> (lowest allowed bound, highest allowed bound or None for unbounded)
RANGE_RULES: dict[str, tuple[int, int | None]] = {
    "time": (0, None),
    "effort": (1, 3),
    "kids": (0, 10),
}
RANGE_PATTERN = re.compile(r"^(\d+)-(\d*)$")
# Bounds above this break SQLite INTEGER comparison (OverflowError), so they are a 422.
SQLITE_INTEGER_MAX = 2**63 - 1


@dataclass(frozen=True)
class RangeFilter:
    lower: int
    upper: int | None  # None means no upper bound (`time=90-`)


@dataclass(frozen=True)
class RecipeQuery:
    q: str = ""
    tags: list[str] = field(default_factory=list)
    time: RangeFilter | None = None
    effort: RangeFilter | None = None
    kids: RangeFilter | None = None


def _range_error(param: str, message: str) -> RequestValidationError:
    return RequestValidationError(
        [{"loc": ("query", param), "msg": message, "type": "value_error"}]
    )


def parse_range(param: str, value: str) -> RangeFilter:
    """Parse a `lower-upper` range and check it against the field's bounds (design D2)."""
    low, high = RANGE_RULES[param]
    match = RANGE_PATTERN.match(value)
    if match is None:
        raise _range_error(param, f"{param} must be lower-upper with whole numbers")
    lower = int(match.group(1))
    upper = int(match.group(2)) if match.group(2) else None
    for bound in (lower, upper):
        if bound is not None and bound > SQLITE_INTEGER_MAX:
            raise _range_error(param, f"{param} bound must not exceed SQLite's integer range")
    limit = f"{high} or less" if high is not None else f"{low} or more"
    for bound in (lower, upper):
        if bound is not None and (bound < low or (high is not None and bound > high)):
            raise _range_error(param, f"{param} must be between {low} and {limit}")
    if upper is not None and lower > upper:
        raise _range_error(param, f"{param} lower bound must not be above its upper bound")
    return RangeFilter(lower, upper)


def recipe_query(
    q: str = Query("", description="Search text: every word must occur in the name."),
    tags: list[str] = Query([], description="A recipe must carry all of these tags."),
    time: str | None = Query(None, description="Range as lower-upper, minutes, empty upper open."),
    effort: str | None = Query(None, description="Range as lower-upper, 1 to 3."),
    kids: str | None = Query(None, description="Range as lower-upper, 0 to 10."),
) -> RecipeQuery:
    """Parse and validate the list parameters; a bad range answers 422 (design D2)."""
    ranges: dict[str, RangeFilter] = {}
    for param, raw in (("time", time), ("effort", effort), ("kids", kids)):
        if raw is not None:
            ranges[param] = parse_range(param, raw)  # returns or raises a 422
    return RecipeQuery(q=q, tags=tags, **ranges)


def _escape_like(value: str) -> str:
    """Escape the LIKE wildcards so the search text matches only itself."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@router.get("", response_model=RecipeList)
async def list_recipes(
    db: AsyncSession = Depends(get_db), query: RecipeQuery = Depends(recipe_query)
) -> RecipeList:
    total = await db.scalar(select(func.count()).select_from(Recipe)) or 0
    stmt = select(Recipe)
    # Every word of the search must occur in the name, in any order (design D4).
    for word in query.q.split():
        stmt = stmt.where(
            Recipe.name_key.like(f"%{_escape_like(search_key(word))}%", escape="\\")
        )
    # A recipe must carry all given tags (design D3).
    for tag in query.tags:
        stmt = stmt.where(
            exists().where(
                recipe_tags.c.recipe_id == Recipe.id,
                recipe_tags.c.tag_id == Tag.id,
                Tag.name_key == search_key(tag),
            )
        )
    # A narrowed range leaves out recipes without a value for that field (design D2).
    for column, rng in (
        (Recipe.time_minutes, query.time),
        (Recipe.effort, query.effort),
        (Recipe.kids_favorite, query.kids),
    ):
        if rng is None:
            continue
        stmt = stmt.where(column >= rng.lower)
        if rng.upper is not None:
            stmt = stmt.where(column <= rng.upper)
    items = list((await db.scalars(stmt.order_by(Recipe.nr))).all())
    return RecipeList(items=items, total=total)


@router.get("/{recipe_id}", response_model=RecipeDetail)
async def get_recipe(recipe_id: int, db: AsyncSession = Depends(get_db)) -> Recipe:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return recipe


async def _resolve_tags(db: AsyncSession, names: list[str]) -> list[Tag]:
    """Map tag names to stored tags: reuse by case-folded name, create what is new.

    New tags go in with `ON CONFLICT DO NOTHING`, so two writes racing on the same
    new tag name reuse the winner's tag instead of failing on the unique constraint.
    """
    resolved: dict[str, Tag] = {}
    for name in names:
        if not name.strip():
            continue
        tag_name, key = normalize_tag_name(name)
        if key in resolved:
            continue
        tag = await db.scalar(select(Tag).where(Tag.name_key == key))
        if tag is None:
            await db.execute(
                text(
                    "INSERT INTO tags (name, name_key) VALUES (:name, :name_key) "
                    "ON CONFLICT(name_key) DO NOTHING"
                ),
                {"name": tag_name, "name_key": key},
            )
            tag = (
                await db.execute(select(Tag).where(Tag.name_key == key))
            ).scalar_one()
        resolved[key] = tag
    return list(resolved.values())


async def _delete_unused_tags(db: AsyncSession) -> None:
    """Remove every tag no recipe carries anymore, in the current transaction (design D5)."""
    await db.flush()  # write pending tag links first, so the DELETE sees the current state
    await db.execute(
        text(
            "DELETE FROM tags WHERE NOT EXISTS "
            "(SELECT 1 FROM recipe_tags WHERE tag_id = tags.id)"
        )
    )


async def _commit_or_conflict(
    db: AsyncSession, nr: int, write: Callable[[], Awaitable[Recipe]]
) -> Recipe:
    """Run the write and commit it; answer 409 when the unique nr constraint catches a race.

    The write includes the pre-check and every flush it triggers, so an `IntegrityError`
    anywhere (design D2) is told apart by the constraint: only `recipes.nr` becomes a 409,
    any other constraint is re-raised.
    """
    try:
        recipe = await write()
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        if "recipes.nr" not in str(exc.orig):
            raise
        await _raise_nr_conflict(db, nr)
    return recipe


async def _raise_nr_conflict(db: AsyncSession, nr: int) -> NoReturn:
    """Answer 409 with the existing recipe that holds the number (design D2).

    The holder may be gone by now; then the body carries only the message, no `recipe`.
    """
    existing = await db.scalar(select(Recipe).where(Recipe.nr == nr))
    if existing is None:
        raise HTTPException(
            status_code=409,
            detail={"message": f"Number {nr} is already used."},
        )
    raise HTTPException(
        status_code=409,
        detail={
            "message": f'Number {nr} is already used by "{existing.name}".',
            "recipe": {"id": existing.id, "name": existing.name},
        },
    )


@router.post("", response_model=RecipeDetail, status_code=status.HTTP_201_CREATED)
async def create_recipe(body: RecipeWrite, db: AsyncSession = Depends(get_db)) -> Recipe:
    async def write() -> Recipe:
        if await db.scalar(select(Recipe.id).where(Recipe.nr == body.nr)) is not None:
            await _raise_nr_conflict(db, body.nr)
        recipe = Recipe(
            nr=body.nr,
            name=body.name,
            effort=body.effort,
            time_minutes=body.time_minutes,
            servings=body.servings,
            kids_favorite=body.kids_favorite,
            ingredients=body.ingredients,
            steps=body.steps,
            tags=await _resolve_tags(db, body.tags),
        )
        db.add(recipe)
        return recipe

    recipe = await _commit_or_conflict(db, body.nr, write)
    await db.refresh(recipe)
    return recipe


@router.put("/{recipe_id}", response_model=RecipeDetail)
async def replace_recipe(
    recipe_id: int, body: RecipeWrite, db: AsyncSession = Depends(get_db)
) -> Recipe:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    async def write() -> Recipe:
        other_id = await db.scalar(
            select(Recipe.id).where(Recipe.nr == body.nr, Recipe.id != recipe_id)
        )
        if other_id is not None:
            await _raise_nr_conflict(db, body.nr)
        recipe.nr = body.nr
        recipe.name = body.name
        recipe.effort = body.effort
        recipe.time_minutes = body.time_minutes
        recipe.servings = body.servings
        recipe.kids_favorite = body.kids_favorite
        recipe.ingredients = body.ingredients
        recipe.steps = body.steps
        recipe.tags = await _resolve_tags(db, body.tags)
        await _delete_unused_tags(db)
        return recipe

    replaced = await _commit_or_conflict(db, body.nr, write)
    await db.refresh(replaced)
    return replaced


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recipe(recipe_id: int, db: AsyncSession = Depends(get_db)) -> None:
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    await db.delete(recipe)
    await _delete_unused_tags(db)
    await db.commit()