from datetime import date

from pydantic import BaseModel, ConfigDict


class PlannedRecipeEntry(BaseModel):
    """One planned recipe of a day (meal-plan-api spec).

    `name` is stored in the entry, so the entry survives the deletion of its
    recipe (ADR-15); `time_minutes` is read from the recipe with an outer join,
    so entries show the current time and deleted recipes answer `null` (R4).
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