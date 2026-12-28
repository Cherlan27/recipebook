Every task is test first: write the failing test (pytest with `TestClient`, Vitest with `mountWithPrimeVue` and mocked `fetch`), then the minimal code, then refactor. The mockups in `docs/design/issue-50-meal-prep/` (README, pages, `meal-prep.css`) are the reference for texts, attributes, layout and states. Commit after each group. Group 6 needs Chromium for Playwright.

Existing tests that compare a whole recipe, form, request body or `Filters` object get the new field (`meal_prep: false` or `mealPrep: false`). The two tests of the changed scenarios "Recipe with only the required fields" (data model) and "Recipe with only the required fields is created" (API) also check that it is no. These are the only allowed changes to existing tests.

## 1. Data model

- [ ] 1.1 `Recipe.meal_prep` (Boolean, not null, default and server default no, CHECK 0 or 1; design D4) with an Alembic revision after `12d02f7de535`. Scenarios "Value outside yes and no", "Recipe with only the required fields", and "Upgrade of a database without meal prep" in `test_real_migrations.py`, starting at revision `12d02f7de535`. The drift test stays green.

## 2. API

- [ ] 2.1 `meal_prep` in `RecipeWrite` (design D3) and `RecipeListItem`, stored by create and replace. Scenarios "Recipe for meal prep is created", "Meal prep is switched off by a replace", "Other values are rejected", "Recipe with only the required fields is created".
- [ ] 2.2 Parameter `meal_prep` in `app/api/recipe_filters.py` (`RecipeQuery`, `recipe_query`, `apply_filters`; design D2). Scenarios "Only recipes for meal prep", "Meal prep combines with the other filters", "Other filter values are rejected".

## 3. Switch and form

- [ ] 3.1 `components/SwitchField.vue` (design D1) with a boolean `v-model` and the props `id`, `label`, `hint` and `atEnd` (name left, switch at the right edge, for the panel). Styles from `meal-prep.css` in `style.css`, without the parts for `states.html`; the hint must not get the negative margin of `.filter-group .hint`. Scenario "Name and hint for screen readers".
- [ ] 3.2 `meal_prep` in the types of `frontend/src/api/recipes.ts` and in `recipeForm.ts` (`RecipeForm`, `emptyForm`, `formFromRecipe`, `toWriteBody`); the switch in `RecipeFormView.vue`, as in `new.html` and `edit.html`. Scenarios "Recipe for meal prep is created", "Meal prep is switched off", "Leaving with a changed switch".

## 4. Recipe page

- [ ] 4.1 The mark in the tag row of `RecipeDetailView.vue`, as in `detail.html`; the row and the tag list also appear for a recipe that has only the mark. Scenarios "Recipe for meal prep", "Mark without tags and source", "Recipe not for meal prep".

## 5. Filter

- [ ] 5.1 `mealPrep` in `recipeFilter.ts`: `Filters`, `parseQuery`, `toQuery`, `toApiParams`, `activeCount`; `meal_prep` in `RecipeListParams` and in the request of `fetchRecipes`. Unit tests, with scenario "Invalid meal prep value in the address".
- [ ] 5.2 The switch in `FilterPanel.vue` between tags and time, as in `filters.html`; `sameFilters` compares it, and `clearAll` turns it off. Scenarios "Switch filters at once" and "Clear all resets the switch" (panel).
- [ ] 5.3 The chip after the tag chips in `RecipeListView.vue`; `clearFilters` turns the filter off. Scenarios "Address restores the switch", "Meal prep chip removed", "Clear all resets the switch" (beside the chips and after "No recipes match"), "Cards stay as they are".

## 6. Browser checks

- [ ] 6.1 New `frontend/ui-checks/meal-prep.check.mjs` with recipes it creates itself: scenarios "Pointer, touch and keyboard", "Layout of the mark at each width", "Place of the switch in the panel", "Contrast of the switch and the mark", and one run through the real app: create a recipe for meal prep in the form, see the mark, find it with the filter.

## 7. Documentation

- [ ] 7.1 arc42 chapter 05: `meal_prep` in the recipe table and its rules, in the API text (answers and filter parameter), `components/SwitchField.vue`, the filter panel, `recipeFilter.ts` and the form.

## 8. Verification

- [ ] 8.1 Run `make -j4 check`; it passes twice in a row.
- [ ] 8.2 Run `make check-ui`; it passes.

Before the merge, by the product owner: scenario "Manual acceptance of meal prep".
