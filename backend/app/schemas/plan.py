from datetime import date

from pydantic import BaseModel, ConfigDict


class PlannedRecipeEntry(BaseModel):
    """One planned recipe of a day (meal-plan-api spec).

    `name` and `time_minutes` are stored in the entry, not read from the recipe:
    the entry survives the deletion of its recipe (ADR-15).
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    date: date
    recipe_id: int | None
    name: str
    time_minutes: int | None


class PlanWrite(BaseModel):
    date: date
    recipe_id: int