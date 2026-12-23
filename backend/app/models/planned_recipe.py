from datetime import date

from sqlalchemy import Date, ForeignKey, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PlannedRecipe(Base):
    """A recipe planned for one day (issue #33, ADR-15).

    The entry keeps the name of its recipe and survives its deletion:
    `ON DELETE SET NULL` leaves the entry with the last name, no recipe and no
    time. The recipe is planned at most once per day; entries without a recipe
    (a deleted recipe) are not bound by that, SQLite treats NULLs as distinct.
    The time is not stored: the API reads it from the recipe with an outer
    join, so entries show the current time and deleted recipes answer `null`
    (review R4). `sqlite_autoincrement` keeps the ids of deleted rows from
    being reused (review R12).
    """

    __tablename__ = "planned_recipes"
    __table_args__ = (
        UniqueConstraint("recipe_id", "date"),
        {"sqlite_autoincrement": True},
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[date] = mapped_column(Date)
    recipe_id: Mapped[int | None] = mapped_column(ForeignKey("recipes.id", ondelete="SET NULL"))
    recipe_name: Mapped[str] = mapped_column(Text)

    @property
    def name(self) -> str:
        """The stored name of the recipe; the API schema answers it as `name`."""
        return self.recipe_name