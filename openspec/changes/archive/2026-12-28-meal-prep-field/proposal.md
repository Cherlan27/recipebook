## Why

The family plans dishes that can be cooked ahead. In their collection 38 of 90 recipes carry this information, and the app has no place for it. The field must exist before the collection is imported (#48). Closes #50.

## What Changes

- A recipe has a yes/no field `meal_prep`. The default is "no"; "no" and "not set" are the same.
- Create and replace accept the field. The list and the detail answer return it.
- The recipe list can be narrowed to dishes for meal prep, together with search, tags and ranges.
- The recipe form gets a switch "Meal prep" at the end of "Details".
- The recipe page shows a mark "Meal prep" in front of the tags, only for "yes".
- The filter panel gets the same switch. It counts as an active filter, has a chip and is part of the address.
- Look, texts and states follow the approved mockups in `docs/design/issue-50-meal-prep/`.

Not included: a mark on the cards of the overview, a filter for "not for meal prep", a field for freezing (it stays a tag), a filter in the recipe picker of the calendar, suggestions, shelf life.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `recipe-data-model`: recipes store whether they suit meal prep.
- `recipe-api`: create, replace, list and detail carry `meal_prep`; the list can be filtered by it.
- `recipe-ui`: switch in the form, mark on the recipe page, switch in the filter panel.

## Impact

- Backend: one column with an Alembic migration (existing recipes get "no"), the recipe schemas and routes, `recipe_filters.py`.
- Frontend: API types, `recipeForm.ts`, `recipeFilter.ts`, a new component for the switch, `RecipeFormView.vue`, `RecipeDetailView.vue`, `FilterPanel.vue`, `RecipeListView.vue`, `style.css`.
- No new dependency, no change to the deployment, no ADR: the filter parameter follows ADR-12, the own markup follows ADR-11.
- Documentation: arc42 chapter 05.
