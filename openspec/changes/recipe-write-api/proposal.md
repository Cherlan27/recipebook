## Why

Recipes can only be read; the only way to add one is a direct database write. The form in #25 needs endpoints to create, change and delete recipes with clear validation errors. Closes #9.

## What Changes

- `POST /api/recipes` (201), `PUT /api/recipes/{id}` (200, full replace), `DELETE /api/recipes/{id}` (204); `404` for an unknown id.
- One write body for create and update: `nr` and `name` required, all other fields optional; `tags` is a list of names.
- Validation errors answer `422` with one message per field; a duplicate `nr` answers `409` with the `id` and `name` of the existing recipe.
- Tags are matched by name regardless of case and created when new.
- Tags that no recipe uses anymore are removed after an update or a delete. **BREAKING** for the data-model rule "the tags themselves remain": it stays true at the database level, but the API now removes orphaned tags.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `recipe-api`: create, update and delete endpoints, validation, `409` on a duplicate number, tag assignment and clean-up.
- `recipe-data-model`: the deletion rule says that the database keeps tags and the API removes orphaned ones.

## Impact

- `backend/app/api/routes/recipes.py`, `backend/app/schemas/recipe.py`, `backend/tests/test_recipes_api.py`.
- No migration, no frontend change (the form follows in #25).
- arc42 chapter 05 lists the new endpoints. No ADR: the change follows ADR 6 (layering) and ADR 8 (database rules).
