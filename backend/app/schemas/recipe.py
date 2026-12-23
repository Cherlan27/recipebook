from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, StrictStr, field_validator

from app.models import Tag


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

    @field_validator("tags", mode="before")
    @classmethod
    def tag_names_sorted(cls, tags: list[Tag]) -> list[str]:
        return sorted(tag.name for tag in tags)


class RecipeList(BaseModel):
    """Envelope of the list answer: the matching recipes and the count of all recipes (ADR-12)."""

    model_config = ConfigDict(from_attributes=True)

    items: list[RecipeListItem]
    total: int


class RecipeWrite(BaseModel):
    nr: int = Field(ge=1)
    name: str
    effort: int | None = Field(default=None, ge=1, le=3)
    time_minutes: int | None = Field(default=None, ge=0)
    servings: int | None = Field(default=None, ge=0)
    kids_favorite: int | None = Field(default=None, ge=0, le=10)
    ingredients: str | None = None
    steps: str | None = None
    tags: list[StrictStr] = []

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Name must not be empty")
        return name


class RecipeDetail(RecipeListItem):
    servings: int | None
    ingredients: str | None
    steps: str | None
    created_at: datetime
    updated_at: datetime
