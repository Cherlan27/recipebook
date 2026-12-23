from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import Tag, recipe_tags
from app.schemas import TagUse

router = APIRouter(prefix="/api/tags")


@router.get("", response_model=list[TagUse])
async def list_tags(db: AsyncSession = Depends(get_db)) -> list[TagUse]:
    """Every stored tag with its use count, most used first, then by name (design D5)."""
    rows = await db.execute(
        select(Tag.name, func.count(recipe_tags.c.recipe_id))
        .outerjoin(recipe_tags, recipe_tags.c.tag_id == Tag.id)
        .group_by(Tag.id)
        .order_by(func.count(recipe_tags.c.recipe_id).desc(), Tag.name_key)
    )
    return [TagUse(name=name, recipes=count) for name, count in rows]