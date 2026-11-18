Every task is test first: write the failing test, then the minimal code, then refactor. No task needs Docker or a running server.

## 1. Backend: data model, migration, API

Model, migration, and schema change together: removing `KidFriendly` breaks the schema import, and the drift test fails until the migration matches the model.

- [x] 1.1 Scenarios "Rating at the bounds", "Rating out of range", "Not rated" (recipe-data-model): in `tests/test_recipe_model.py` replace the `kid_friendly` tests with tests for 0 and 10 accepted, -1 and 11 rejected by a direct SQL insert, and `null` read back as `None`; replace `KidFriendly` with `kids_favorite` (`int | None`, CHECK `kids_favorite_range`) in `app/models/recipe.py` and `app/models/__init__.py` (design D1).
- [x] 1.2 Scenario "Several recipes with tags are stored and read back" and "Recipe with only the required fields": update the existing model tests to fill `kids_favorite` instead of `kid_friendly`.
- [x] 1.3 Scenario "Upgrade of a database with recipes": in `tests/test_real_migrations.py` add a test that upgrades to `aee96801fd95`, inserts recipes with `kid_friendly` `yes`, `with_adjustments`, `no`, `null` and one tag link, upgrades to head, and asserts: no `kid_friendly` column, `kids_favorite` `null` for all, other fields and the link unchanged, `kids_favorite` 11 and `effort` 4 rejected. Then create the revision with `uv run alembic revision --autogenerate`, adjust it per design D1/D2, and keep the drift test green.
- [x] 1.4 Scenarios "List entries carry the overview fields", "List entry with a rating of 0", "List entry of a recipe with only the required fields", "Detail with all fields" (recipe-api): update `tests/test_recipes_api.py` to expect `kids_favorite` and no `kid_friendly` key, add the 0 case; change `RecipeListItem` in `app/schemas/recipe.py` to `kids_favorite: int | None` (design D4).

## 2. Frontend: display

- [x] 2.1 Scenarios "Rated recipe in the overview", "Rating of 0", "Unrated recipe", "Overview shows recipes sorted by number" (recipe-ui): update `RecipeListView.test.ts` for `Kids' favorite: 7/10`, `0/10`, and no label for `null`; change `src/api/recipes.ts` to `kids_favorite: number | null` and `RecipeListView.vue` per design D3.
- [x] 2.2 Scenarios "Rated recipe in the detail view", "Rating of 0", "Unrated recipe", "Detail with all fields", "Detail with only the required fields" (recipe-ui): update `RecipeDetailView.test.ts` the same way; change `RecipeDetailView.vue` and delete `src/kidFriendlyLabel.ts`.

## 3. Documentation

- [x] 3.1 Replace `kid_friendly` with `kids_favorite` (0–10, CHECK) in `docs/arc42/adoc/05_building_block_view.adoc` (data model table and text) and `08_concepts.adoc` (integrity bullet). No ADR: the change follows ADR-8.

## 4. Verification

- [ ] 4.1 Run `make check` twice in a row; both pass.
- [ ] 4.2 `trail grep "kid_friendly"` and `trail grep "kidFriendly"` find no hits outside the migrations and `openspec/`.

Note (human step after merge, not a worker task): scenario "Upgrade on the Raspberry Pi". Deploy on the Pi, check that `app.db.bak-aee96801fd95` exists and the application starts.
