Every task is test first: write the failing pytest test in `backend/tests/test_recipes_api.py` (use the `client` and `db_session` fixtures), then the minimal code, then refactor. No task needs Docker or a running server.

## 1. Create

- [x] 1.1 Scenarios "Recipe with all fields is created" and "Recipe with only the required fields is created" (recipe-api): add `RecipeWrite` to `app/schemas/recipe.py` and export it (design D1); add `POST /api/recipes` answering `201` with `RecipeDetail`. Tags may be plain new tags in this task.
- [ ] 1.2 Scenario "Existing and new tags": extract `normalize_tag_name` in `app/models/tag.py` and use it in the `Tag` validator (design D3; the existing tag model tests stay green); add `_resolve_tags` in `recipes.py` and use it in `POST` (design D4).
- [ ] 1.3 Scenarios "Several invalid fields" and "Negative numbers": bounds and the `name` validator in `RecipeWrite`; assert `422`, the field names in `detail[].loc`, a non-empty `msg` each, and that no recipe is stored.
- [ ] 1.4 Scenario "Number is taken": check the number before insert and map an `IntegrityError` on `nr` to the same `409` body (design D2).

## 2. Replace

- [ ] 2.1 Scenarios "Recipe is changed" and "Unknown recipe is changed": `PUT /api/recipes/{id}` with full replace (design D6). For `updated_at`, set an old value in the database first and assert it changed; assert `created_at` is unchanged (no comparison of two clock reads).
- [ ] 2.2 Scenario "Recipe keeps its own number" and the `409` of "Number is taken" for `PUT` (another recipe's number).
- [ ] 2.3 Scenario "Tag is removed from a recipe": `_delete_unused_tags` (design D5) called in `PUT` before commit.

## 3. Delete

- [ ] 3.1 Scenarios "Recipe is deleted", "Unknown recipe is deleted" and "Last recipe with a tag is deleted": `DELETE /api/recipes/{id}` answering `204`, `404` for an unknown id, `_delete_unused_tags` before commit. The data-model tests for deleting directly in the database stay unchanged and green.

## 4. Documentation

- [ ] 4.1 In `docs/arc42/adoc/05_building_block_view.adoc` list `POST`, `PUT` and `DELETE /api/recipes…` where the recipe endpoints are listed (interface lines and the `app/api/routes` row), and state that the API removes unused tags. No ADR.

## 5. Verification

- [ ] 5.1 Run `make check` twice in a row; both pass.

Note (human step after merge, not a worker task): Definition of Done of #9 – on the Raspberry Pi, create, change and delete a recipe with `curl`.
