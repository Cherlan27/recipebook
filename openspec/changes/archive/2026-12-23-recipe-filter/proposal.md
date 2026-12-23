## Why

The overview shows every recipe in one long list. With a growing book the user needs to find a recipe that fits the situation: by name, by tags, and by time, effort and kids' favorite. Filtering runs in the backend, so the list stays fast and the API is ready for paging later. Closes #10.

## What Changes

- **BREAKING (API):** `GET /api/recipes` answers `{"items": [...], "total": n}` instead of a bare array; `total` counts all recipes. All callers move to the new shape (ADR 12).
- `GET /api/recipes` takes optional parameters: `q` (name search: every word must occur, in any order; case-insensitive also for umlauts), repeated `tags` (a recipe must carry all of them), and ranges `time`, `effort`, `kids` as `lower-upper` (empty upper = no upper bound). A narrowed range leaves out recipes without a value for that field. Invalid parameters answer `422`.
- New `GET /api/tags`: every tag with the number of recipes that carry it.
- Recipes get a stored search key of their name (NFC, trimmed, casefolded); a migration fills it for existing recipes.
- Overview: search field, "Filters" button with the number of active filters, active filters as removable chips with "Clear all", result count "3 of 7 recipes", no-match hint, loading state.
- Filter panel (bottom sheet on the phone, side panel from 640 px): tags as 6 "Most used" quick picks plus a tag search; two-thumb range sliders for time, effort and kids' favorite.
- Search and filters live in the address (`#/?q=…&tags=…&time=15-60`); only the answer to the latest request updates the list.
- The form's tag suggestions use `GET /api/tags`.
- Look and layout follow the approved mockups in `docs/design/issue-10-recipe-filter/`.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `recipe-api`: the list answer becomes an envelope with `total`; search, tag and range filters; tag list endpoint.
- `recipe-data-model`: recipes carry a search key of their name, filled by the upgrade.
- `recipe-ui`: search, filter panel, active filters, result count, loading and no-match states, state in the address; the layout requirement also covers the filter mockups.

## Impact

- `backend/app`: `api/routes/recipes.py` (filters, envelope), new `api/routes/tags.py`, `models/recipe.py` (search key), `schemas/recipe.py` and a tag schema, `main.py` (router), a new Alembic revision.
- `frontend/src`: `api/recipes.ts` (list envelope, filter parameters, abort, tag list), `views/RecipeListView.vue`, new filter panel component and pure filter logic module, `views/RecipeFormView.vue` (tag suggestions, list envelope), `style.css`.
- No new dependency: PrimeVue 4 ships `Drawer`, `Slider` and `AutoComplete` (ADR 11).
- New ADR 12; arc42 chapters 05, 08 and 09. The deploy runs the new migration on the Pi (backup first, ADR 8).
