from datetime import UTC, datetime

from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, ForeignKey, Table, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.db.base import Base
from app.models.normalize import search_key
from app.models.tag import Tag


recipe_tags = Table(
    "recipe_tags",
    Base.metadata,
    Column("recipe_id", ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


def utcnow() -> datetime:
    """Current UTC time as a naive datetime: SQLite has no time-zone type, values are UTC by convention."""
    return datetime.now(UTC).replace(tzinfo=None)


class Recipe(Base):
    __tablename__ = "recipes"
    __table_args__ = (
        CheckConstraint("effort BETWEEN 1 AND 3", name="effort_range"),
        CheckConstraint("kids_favorite BETWEEN 0 AND 10", name="kids_favorite_range"),
        # The database holds the yes/no rule too (design D4, #50).
        CheckConstraint("meal_prep IN (0, 1)", name="meal_prep_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nr: Mapped[int] = mapped_column(unique=True)
    name: Mapped[str] = mapped_column(Text)
    # Case-folded name for searching; SQLite's LIKE and lower() only fold ASCII (ADR-12).
    name_key: Mapped[str] = mapped_column(Text)
    effort: Mapped[int | None]
    time_minutes: Mapped[int | None]
    servings: Mapped[int | None]
    kids_favorite: Mapped[int | None]
    ingredients: Mapped[str | None] = mapped_column(Text)
    steps: Mapped[str | None] = mapped_column(Text)
    # Random token (32 hex characters) of the photo files, or NULL without a photo (ADR-17).
    photo: Mapped[str | None] = mapped_column(Text)
    # Web address of the original recipe, or NULL without a source (#44).
    source_url: Mapped[str | None] = mapped_column(Text)
    # The dish is good to cook ahead; "no" and "not set" are the same (#50).
    meal_prep: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow, server_default=func.current_timestamp()
    )

    # The database removes the links (ON DELETE CASCADE), see ADR-8 / design D7.
    tags: Mapped[list[Tag]] = relationship(
        secondary=recipe_tags, back_populates="recipes", lazy="selectin", passive_deletes=True
    )

    @validates("name")
    def _set_name_key(self, _key: str, value: str) -> str:
        self.name_key = search_key(value)
        return value
