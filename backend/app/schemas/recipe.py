from datetime import datetime
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr, field_validator

from app.models import Tag
from app.schemas.source_url import normalize_source_url


class RecipeListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nr: int
    name: str
    effort: int | None
    time_minutes: int | None
    kids_favorite: int | None
    tags: list[str]
    # The token of the photo files, or null without a photo (ADR-17).
    photo: str | None
    # The dish is good to cook ahead (#50).
    meal_prep: bool

    @field_validator("tags", mode="before")
    @classmethod
    def tag_names_sorted(cls, tags: list[Tag]) -> list[str]:
        return sorted(tag.name for tag in tags)


class RecipeList(BaseModel):
    """Envelope of the list answer: the matching recipes and the count of all recipes (ADR-12)."""

    model_config = ConfigDict(from_attributes=True)

    items: list[RecipeListItem]
    total: int


class RecipeFields(BaseModel):
    """The fields of a recipe without its number; the write body and an import entry
    share them (issue #48)."""

    name: str
    effort: int | None = Field(default=None, ge=1, le=3)
    time_minutes: int | None = Field(default=None, ge=0)
    servings: int | None = Field(default=None, ge=0)
    kids_favorite: int | None = Field(default=None, ge=0, le=10)
    ingredients: str | None = None
    steps: str | None = None
    tags: list[StrictStr] = []
    # The web address of the original recipe, or None without a source (#44).
    source_url: str | None = None
    # Only JSON true or false is accepted, so a wrong import value fails (design D3, #50).
    meal_prep: StrictBool = False

    @field_validator("source_url", mode="before")
    @classmethod
    def check_source_url(cls, value: str | None) -> str | None:
        return normalize_source_url(value)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Name must not be empty")
        return name


class RecipeWrite(RecipeFields):
    nr: int = Field(ge=1)


class ImportedRecipe(RecipeFields):
    """One entry of an import file (issue #48): the fields of a recipe without `nr`,
    plus the name of its photo file. Unknown fields, `nr` included, make it invalid."""

    model_config = ConfigDict(extra="forbid")

    # Plain file name of the photo in the `photos` folder next to the file (design D6);
    # None without a photo.
    photo_file: str | None = None

    @field_validator("photo_file")
    @classmethod
    def check_photo_file(cls, value: str | None) -> str | None:
        """Only a plain file name: a path or a link out of the folder is invalid (design D6)."""
        if value is None:
            return None
        if (
            not value.strip()
            or any(ch in value for ch in "/\\:")
            or "\x00" in value
            or value in (".", "..")
            or Path(value).is_absolute()
        ):
            raise ValueError("Photo file must be a plain file name inside the photos folder")
        return value


class RecipeDetail(RecipeListItem):
    servings: int | None
    ingredients: str | None
    steps: str | None
    source_url: str | None
    created_at: datetime
    updated_at: datetime
