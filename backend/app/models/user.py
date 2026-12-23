from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.db.base import Base
from app.models.normalize import search_key
from app.models.recipe import utcnow

if TYPE_CHECKING:
    from app.models.session import Session


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Displayed spelling: trimmed, as first entered.
    username: Mapped[str] = mapped_column(Text)
    # Case-folded name for the case-insensitive, trim-insensitive login comparison
    # and for uniqueness, like recipes.name_key and tags.name_key (design D2).
    username_key: Mapped[str] = mapped_column(Text, unique=True)
    # Argon2id hash only, never the password (design D6).
    password_hash: Mapped[str] = mapped_column(Text)
    blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, server_default=func.current_timestamp()
    )

    # The database removes the sessions with the account (ON DELETE CASCADE).
    sessions: Mapped[list["Session"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )

    @validates("username")
    def _set_username_key(self, _key: str, value: str) -> str:
        self.username_key = search_key(value)
        return value