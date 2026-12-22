## Why

The API can create, replace and delete recipes (#9), but the app can only show them. To move the paper recipe book into the app, the user needs a form to add, change and delete recipes. Closes #25.

## What Changes

- New pages `/recipes/new` and `/recipes/:id/edit` with one form for all recipe fields; only the name is required.
- The recipe number is not shown in the form: a new recipe gets the largest number + 1, an edited recipe keeps its number.
- Effort as four segments, kids' favorite as a number with − and +, ingredients and steps as one text area each with a live line count, tags as chips with suggestions of existing tags.
- Saving state that blocks a second submit; errors from the browser check and from the API appear at the field and in a summary; input is never lost.
- "New recipe" in the overview (also when it is empty), "Edit" and "Delete" in the detail view; delete and leaving with unsaved changes ask first.
- A toast confirms a save or a delete.
- Look and layout follow the approved mockups in `docs/design/issue-25-recipe-form/`.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `recipe-ui`: create, edit and delete recipes in the app; the layout requirement also covers the form mockups.

## Impact

- `frontend/src`: `api/recipes.ts` (write calls and error types), `router.ts` (two routes), new form view and form logic, `RecipeListView.vue`, `RecipeDetailView.vue`, `App.vue` and `main.ts` (toast and confirm services), `style.css`, `test/mountWithPrimeVue.ts`.
- No backend change and no new dependency: the form uses PrimeVue components that ship with the installed `primevue` 4 (ADR 11).
- arc42 chapter 05 (frontend building blocks) and chapter 09 (routes of ADR 9).
