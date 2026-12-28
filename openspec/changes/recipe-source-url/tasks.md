Every task is test first: write the failing test (pytest with `TestClient`, Vitest with `mountWithPrimeVue` and mocked `fetch`), then the minimal code, then refactor. The mockups in `docs/design/issue-44-recipe-source-url/` (README, pages, `source.css`) are the reference for texts, layout and states. Commit after each group. Group 5 needs Chromium for Playwright. No test opens a page outside the app.

Existing tests that compare a whole recipe, form or request body get the new field (`source_url: null` or `source: ''`). This is the only allowed change to existing tests.

## 1. Data model

- [ ] 1.1 Nullable text column `Recipe.source_url` with an Alembic revision; scenario "Upgrade of a database without sources" in `test_real_migrations.py`, starting at revision `4d90e8534817`. The drift test stays green.

## 2. API

- [ ] 2.1 `normalize_source_url` in `app/schemas/source_url.py` (design D2), with parametrized unit tests for every value of the scenarios "Missing scheme is added", "Complete addresses stay as they are", "Other text is rejected" and "Unsafe addresses are rejected".
- [ ] 2.2 `source_url` in `RecipeWrite` (with the check) and `RecipeDetail`, stored by create and replace. Tests through the API: "Recipe with a source is created", "Source is removed", "Missing scheme is added", "Other text is rejected" and "Unsafe addresses are rejected" (exact message, only `source_url` named, nothing stored), "Rejected replace keeps the stored source".

## 3. Form

- [ ] 3.1 `source_url` in the types of `frontend/src/api/recipes.ts`; `source` in `recipeForm.ts` (`emptyForm`, `formFromRecipe`, `toWriteBody`, `fieldFromLoc`; design D1, D4).
- [ ] 3.2 Field "Source" in `RecipeFormView.vue` with the texts and attributes of `new.html`, and the label for the summary. Scenarios "Recipe with a source is created", "Source is changed and removed", "Source is refused", "Leaving with a changed source".

## 4. Recipe page

- [ ] 4.1 `sourceDomain` in `display.ts` (design D3); scenario "Shown domain".
- [ ] 4.2 Source beside the tags in `RecipeDetailView.vue`, styles from `source.css` in `style.css`. Scenarios "Recipe with a source", "Source without tags", "Recipe without a source".

## 5. Browser checks

- [ ] 5.1 New `frontend/ui-checks/source.check.mjs` with recipes it creates itself: scenarios "Layout of the source at each width", "Recipe without a source" (distances: tiles to tags 14 px, tags to plan row 14 px), "Contrast of the source", "Recipe with a source is created", "Source is refused" (focus on the summary, its link moves the focus to the field, `aria-invalid`), keyboard focus on the link is visible.

## 6. Documentation

- [ ] 6.1 arc42 chapter 05: `source_url` in the recipe table and its rules, `app/schemas/source_url.py`, `display.ts`, the form and the recipe page.

## 7. Verification

- [ ] 7.1 Run `make -j4 check`; it passes twice in a row.
- [ ] 7.2 Run `make check-ui`; it passes.

After the merge or before it, by the product owner: scenario "Manual acceptance of the source".
