import unicodedata
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.db.base import Base
from app.models.normalize import search_key

if TYPE_CHECKING:
    from app.models.recipe import Recipe


def normalize_tag_name(value: str) -> tuple[str, str]:
    """Normalized display name and its case-folded unique key.

    NFC first: macOS input and copy-paste produce decomposed umlauts that look identical.
    casefold() deliberately maps "sharp s" to "ss", so "Masse" and the "ss" spelling match.
    """
    name = unicodedata.normalize("NFC", value).strip()
    if not name:
        raise ValueError("Tag name must not be empty")
    return name, search_key(value)


class Tag(Base):
    __tablename__ = "tags"
    __table_args__ = (CheckConstraint("name_key <> ''", name="name_key_not_empty"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    # Displayed spelling: trimmed, as first created.
    name: Mapped[str] = mapped_column(Text)
    # Case-folded name. SQLite's NOCASE and lower() only fold ASCII, so uniqueness
    # regardless of case (including umlauts) is enforced on this column instead.
    # casefold() deliberately maps "ß" to "ss", so "Maße" and "Masse" are the same tag.
    name_key: Mapped[str] = mapped_column(Text, unique=True)

    recipes: Mapped[list["Recipe"]] = relationship(
        secondary="recipe_tags", back_populates="tags", passive_deletes=True
    )

    @validates("name")
    def _normalize_name(self, _key: str, value: str) -> str:
        name, key = normalize_tag_name(value)
        self.name_key = key
        return name
