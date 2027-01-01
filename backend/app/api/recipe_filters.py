"""Search and filters of the recipe list: query parameters in, SQL conditions out (ADR-12)."""

import re
from dataclasses import dataclass, field

from fastapi import Query
from fastapi.exceptions import RequestValidationError
from sqlalchemy import Select, exists

from app.models import Recipe, Tag, recipe_tags
from app.models.normalize import search_key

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
    meal_prep: bool = False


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
    meal_prep: str | None = Query(None, description="Only recipes to cook ahead; only `true`."),
) -> RecipeQuery:
    """Parse and validate the list parameters; a bad range answers 422 (design D2)."""
    ranges: dict[str, RangeFilter] = {}
    for param, raw in (("time", time), ("effort", effort), ("kids", kids)):
        if raw is not None:
            ranges[param] = parse_range(param, raw)  # returns or raises a 422
    return RecipeQuery(q=q, tags=tags, meal_prep=_parse_meal_prep(meal_prep), **ranges)


def _parse_meal_prep(value: str | None) -> bool:
    """The filter parameter knows only `true`; anything else answers 422 (design D2, #50)."""
    if value is None or value == "true":
        return value == "true"
    raise _range_error("meal_prep", "meal_prep must be `true` or absent")


def _escape_like(value: str) -> str:
    """Escape the LIKE wildcards so the search text matches only itself."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def apply_filters(stmt: Select[tuple[Recipe]], query: RecipeQuery) -> Select[tuple[Recipe]]:
    """Narrow a recipe query by search, tags and ranges; all conditions combine with AND."""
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
    # Only recipes to cook ahead; the flag is not null, so no recipe is left out by accident.
    if query.meal_prep:
        stmt = stmt.where(Recipe.meal_prep.is_(True))
    return stmt
