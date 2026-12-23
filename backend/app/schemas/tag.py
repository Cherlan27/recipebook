from pydantic import BaseModel


class TagUse(BaseModel):
    """One stored tag with the number of recipes that carry it."""

    name: str
    recipes: int