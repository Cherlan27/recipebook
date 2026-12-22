## Context

The frontend has two views (`RecipeListView`, `RecipeDetailView`), a typed read client (`api/recipes.ts`), pure display helpers (`display.ts`, `toLines.ts`) and PrimeVue 4 with the orange Aura preset (ADR 11). There is no app header: each view has its own back link. State lives in the views; Pinia is deferred (ADR 3). Routes use hash mode (ADR 9). The write API from #9 answers `201`/`200`/`204`, `404`, `409` with `{detail: {message, recipe?}}` and `422` in FastAPI's `{detail: [{loc, msg}]}` shape. The approved mockups and all UI rules are in `docs/design/issue-25-recipe-form/` (README, `ux-review.md`).

## Goals / Non-Goals

**Goals:** create, edit and delete recipes in the app, matching the mockups; logic that Vitest can test without a browser.

**Non-Goals:** batch entry ("Save and add another"), renumbering recipes, offline drafts, any backend change, an app-wide header.

## Decisions

**D1 – One form view for both modes.** `views/RecipeFormView.vue` serves `/recipes/new` and `/recipes/:id/edit`; the route decides the mode. `/recipes/new` is declared before `/recipes/:id`, so "new" is never read as an id. Rejected: two views (the form markup and rules would be duplicated).

**D2 – Form rules as pure functions in `recipeForm.ts`.** `emptyForm()`, `formFromRecipe(detail)`, `toWriteBody(form, nr)`, `nextNumber(recipes)`, `countLines(text)`, `stepKids(value, delta)`, `validate(form)` and `fieldFromLoc(loc)` (maps `time_minutes` to `time`, etc.). The view only binds them. Rejected: rules inside the component (hard to test without a browser).

**D3 – Write calls and typed errors in `api/recipes.ts`.** `createRecipe(body)`, `replaceRecipe(id, body)`, `deleteRecipe(id)`. They throw `ValidationError` with a field → message map on `422`, `ConflictError` on `409`, the existing `NotFoundError` on `404` and `BackendUnavailableError` on network errors and `5xx`.

**D4 – Number on create.** The form loads the list once, sends `nextNumber + 1`; on `ConflictError` it reloads the list and sends once more. A second `409` is shown like a failed save. Edit sends the stored `nr`. Rejected: let the API assign the number (changes the #9 contract for no gain with one user).

**D5 – Tag suggestions come from the list endpoint.** There is no tags endpoint; the form counts tag uses over `GET /api/recipes`, which D4 loads anyway. PrimeVue `AutoComplete` with `multiple` shows chips and suggestions; the last suggestion is "Add new tag “…”". Case-insensitive matching uses `toLocaleLowerCase()`; the API keeps the stored spelling (#9).

**D6 – PrimeVue services for toast and confirm.** `ToastService` and `ConfirmationService` are registered in `main.ts` and in `mountWithPrimeVue`; `<Toast>` and `<ConfirmDialog>` sit in `App.vue`, so a toast survives the route change after save or delete. Both dialogs set `defaultFocus: 'reject'`; the reject button ("Keep …") comes first in the DOM. No new dependency (ADR 11).

**D7 – Unsaved changes.** The view keeps a snapshot of the loaded form; "dirty" means the current form differs from it. `onBeforeRouteLeave` asks through the confirm service unless the form is clean or a save just succeeded; a `beforeunload` handler covers reload and closing the tab.

**D8 – Effort and kids' favorite.** Effort uses `SelectButton` with four options (`null`, 1, 2, 3) and no deselect. Kids' favorite uses `InputNumber` with `showButtons`, `min` 0, `max` 10, placeholder "0–10"; `stepKids` gives 1 for "+" and 0 for "−" on an empty value.

**D9 – Styles.** New tokens (`--danger*`, `--field-border`) and the form classes from the mockup `form.css` go into `style.css`; PrimeVue components get the app look through `class`/`pt`, as in #18. The action bar is `position: sticky; bottom: 0`.

## Risks / Trade-offs

- [Two tabs create a recipe at the same time] → D4 retries once; a second conflict asks the user to save again.
- [The list grows large and D4/D5 load it on every new form] → fine for a home recipe book; revisit with a tags endpoint if it gets slow.
- [`beforeunload` text cannot be customized] → browsers show their own question; the in-app dialog covers in-app navigation.
