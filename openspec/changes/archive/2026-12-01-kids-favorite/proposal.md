## Why

The three-value `kid_friendly` enum is too coarse to find the recipes children like most. Users want a "Kids' favorite" rating from 0 to 10 instead. It must land before the recipe form (#9) and the filter (#10), so both use the new scale. Closes #19.

## What Changes

- **BREAKING** Replace the `kid_friendly` column and the `KidFriendly` enum with `kids_favorite`: integer, nullable, 0 to 10, enforced by a named CHECK constraint. `null` means "not rated"; 0 is a real rating.
- New Alembic migration replaces the column without converting values. There are no real recipes yet, also not on the Raspberry Pi, so `kids_favorite` is `null` for every existing recipe.
- **BREAKING** The list and detail endpoints return `kids_favorite` instead of `kid_friendly`.
- Overview and detail view show the rating as `<n>/10` with the label "Kids' favorite", and nothing when it is `null`. `kidFriendlyLabel` is removed.
- arc42 sections 5 and 8 are updated to the new field.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `recipe-data-model`: the stored field list and the kid-friendliness range requirement change to `kids_favorite` 0 to 10; the upgrade of existing databases is added.
- `recipe-api`: list and detail responses carry `kids_favorite` instead of `kid_friendly`.
- `recipe-ui`: overview and detail view show `<n>/10` labelled "Kids' favorite".

## Impact

- Backend: `app/models/recipe.py`, `app/models/__init__.py`, `app/schemas/recipe.py`, a new revision in `app/db/migrations/versions/`, tests in `tests/`.
- Frontend: `src/api/recipes.ts`, `src/kidFriendlyLabel.ts` (removed), `RecipeListView.vue`, `RecipeDetailView.vue`, and their tests.
- Docs: `docs/arc42/adoc/05_building_block_view.adoc`, `08_concepts.adoc`. No ADR: the change uses the existing migration approach (ADR-8).
- Deployment: the database on the Raspberry Pi is migrated on the next start; the startup migration writes an `app.db.bak-*` backup first.
