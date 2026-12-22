Every task is test first: write the failing Vitest test, then the minimal code, then refactor. Mount views with `mountWithPrimeVue` and a memory-history router; mock `fetch` as the existing view tests do. No task needs a running backend. The mockups in `docs/design/issue-25-recipe-form/` (README and pages) are the reference for texts, layout and states.

## 1. API client

- [ ] 1.1 `createRecipe`, `replaceRecipe`, `deleteRecipe` in `api/recipes.ts` with a `RecipeWrite` type; `ValidationError` (field → message map from `detail[].loc[-1]`) on `422`, `ConflictError` on `409`, `NotFoundError` on `404`, `BackendUnavailableError` on network errors and `5xx` (design D3).

## 2. Form rules

- [ ] 2.1 `recipeForm.ts` with `emptyForm`, `formFromRecipe`, `toWriteBody`, `nextNumber`, `countLines`, `stepKids`, `validate`, `fieldFromLoc` (design D2, D4, D8). Cover: numbers 1, 2, 7 give 8 and an empty list gives 1; empty optional fields become `null`; the name is trimmed; `stepKids` from empty gives 1 / 0 and stops at 0 and 10; blank lines are not counted; a name of only spaces fails.

## 3. Form view: create and edit

- [ ] 3.1 Routes `/recipes/new` (before `/recipes/:id`) and `/recipes/:id/edit` to `views/RecipeFormView.vue` (design D1). Scenario "Recipe with only a name": sends `nr` 8 and opens the detail view.
- [ ] 3.2 Scenario "Number taken by a parallel save": reloads the list and retries once on `ConflictError`; a second conflict shows the save-failed message.
- [ ] 3.3 Scenario "Name and tags changed": the edit form loads recipe 4, sends a full replace with `nr` 12, opens the detail view. An unknown id shows the not-found hint of the detail view.
- [ ] 3.4 Scenarios "Effort and kids' favorite", "Kids' favorite bounds", "Line count": `SelectButton` with four options, `InputNumber` with buttons and placeholder "0–10", text areas with live counts (design D8).
- [ ] 3.5 Scenarios "Existing tag suggested" and "Chip removed": `AutoComplete` multiple with suggestions and use counts from the list, "Add new tag “…”", no case duplicate (design D5).

## 4. Saving and errors

- [ ] 4.1 Scenario "Double tap": the submit button is disabled and reads "Saving …" while the request is open.
- [ ] 4.2 Scenarios "Name missing", "API rejects a field", "Server not reachable": field messages under the field, the summary at the top with links and focus, input kept.

## 5. Entry points, dialogs and toasts

- [ ] 5.1 Register `ToastService` and `ConfirmationService` in `main.ts` and in `test/mountWithPrimeVue.ts`; put `<Toast>` and `<ConfirmDialog>` in `App.vue` (design D6).
- [ ] 5.2 Scenario "New recipe from the overview": the button in the overview title row and in the empty-database hint.
- [ ] 5.3 Scenario "Edit from the detail view" and the "Delete" button in the detail view.
- [ ] 5.4 Scenarios "Delete confirmed", "Delete cancelled", "Toast after delete": confirmation with the recipe name, focus on "Keep recipe".
- [ ] 5.5 Toast "Recipe saved." after create and edit (part of requirement "Saves and deletes are confirmed by a toast").
- [ ] 5.6 Scenarios "Cancel with changes" and "Cancel without changes": `onBeforeRouteLeave` with the confirm service and a `beforeunload` handler while dirty (design D7).

## 6. Layout

- [ ] 6.1 Port the form styles and tokens from `docs/design/issue-25-recipe-form/form.css` into `style.css` (design D9): cards, fields, sticky action bar, error summary, chips (44 px remove target), suggestion list max 280 px, desktop grid with ingredients 360 px and steps beside, name and tag inputs max 640 px from 1024 px. Check the build; the visual check is task 8.

## 7. Documentation

- [ ] 7.1 arc42 chapter 05: list `RecipeFormView.vue`, `recipeForm.ts`, the new routes and the write calls in the frontend table. Chapter 09 (ADR 9 summary): add the routes `/recipes/new` and `/recipes/:id/edit`. No ADR.

## 8. Verification

- [ ] 8.1 Run `make check` twice in a row; both pass.

Note (human step before merge, not a worker task): scenario "Manual acceptance of the form against the mockups" at 390, 768 and 1280 px with dev data; after merge, the Raspberry Pi check from the Definition of Done of #25.
