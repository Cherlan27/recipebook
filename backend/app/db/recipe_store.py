"""The write code shared by the create route and the bulk import (issue #48, design D2).

The rules for storing a recipe with its tags live here once; the HTTP route and the
import command use them, so both store the same values the same way.
"""

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Recipe, Tag
from app.models.tag import normalize_tag_name
from app.schemas.recipe import RecipeFields


async def resolve_tags(db: AsyncSession, names: list[str]) -> list[Tag]:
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


async def build_recipe(db: AsyncSession, nr: int, fields: RecipeFields) -> Recipe:
    """Build a Recipe from checked fields; its tags are resolved and attached."""
    return Recipe(
        nr=nr,
        name=fields.name,
        effort=fields.effort,
        time_minutes=fields.time_minutes,
        servings=fields.servings,
        kids_favorite=fields.kids_favorite,
        ingredients=fields.ingredients,
        steps=fields.steps,
        source_url=fields.source_url,
        meal_prep=fields.meal_prep,
        tags=await resolve_tags(db, fields.tags),
    )