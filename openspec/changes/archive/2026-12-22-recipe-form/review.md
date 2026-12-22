# Review: recipe-form

## Round 1

Base `bce77bf` · Head `0c9395b` · 2026-12-22 · Reviewer: pi/qwen4

### Summary
The change implements create, edit and delete with tests for every delta-spec scenario, and `make check` passes. The unsaved-changes and double-submit guards hold (Escape on the discard dialog only aborts the leave, it never bypasses it), and the confirm dialogs really focus "Keep …" (PrimeVue 4.5 sets `autofocus` on the reject button, which the Dialog focuses programmatically). Two error-path gaps: a 422 on `servings` is not shown under the field, and a failed delete gives no feedback.

### Verification
| step | result |
|---|---|
| `make check` | ✅ backend 90 passed, frontend 114 passed (13 files), build ok, openspec 8/8 |
| `trail check` | ✅ no conflicts (6 "worth a look": PrimeVue mentions vs the 4.x learning; all false positives, PrimeVue stays ^4.5.5, package.json and lock file unchanged) |

### Findings

#### R1 · MAJOR · `frontend/src/views/RecipeFormView.vue:449`
The spec requirement "Errors are shown at the field and input is kept" says a `422` SHALL be shown under the field it names. Only `name` and `time` have the error markup (`has-error`, `aria-invalid`, `#<field>-error`); the `servings` field does not. The backend rejects negative `servings` (`ge=0` in `backend/app/schemas/recipe.py:30`) and the Serves input takes any numeric text, so when the user types "-1", the message appears only in the summary; the field itself shows no error and no `aria-invalid`. Proof: read the template (lines 449–462 have no error branch) and the schema; the API test in `recipes.test.ts` shows a 422 map is produced, but no view test covers `servings`. Fix: mirror the `time` markup (error class, `aria-invalid`, `#servings-error` paragraph) on the servings field.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R2 · MINOR · `frontend/src/views/RecipeDetailView.vue:54`
The delete `accept` callback is `async` and awaits `deleteRecipe(id)` with no error handling. When the backend does not answer, answers 5xx, or the recipe was deleted meanwhile (404), the rejection is unhandled: the dialog closes, no toast or message appears, and the user stays on the detail page with no feedback — while the form view handles the same failure with a visible message (`failSave` in `RecipeFormView.vue`). Proof: read lines 54–59; PrimeVue calls the callback without awaiting or catching. Fix: catch the error and show a failure message or toast, staying on the page.

- Recommendation: fix
- Decision: fix
- Status: fixed
## Round 2

Base `8e63383` · Head `e676de3` · 2026-12-22 · Reviewer: human acceptance (product owner) and coordinator, in the running app (dev servers, seeded data, Chromium at 390 and 1280 px)

### Summary

Manual acceptance against the mockups found one CRITICAL readability bug and three smaller defects that the tests do not see (they check classes, not rendered colors or route reuse).

### Findings

#### R3 · CRITICAL · `frontend/src/style.css:645`
The selected effort segment is unreadable: `.p-togglebutton-checked` gets the orange background and white text, but PrimeVue's inner `.p-togglebutton-content` keeps its own white background in the checked state, so the label is white on white with only a thin orange edge. Found by the product owner; computed styles show `color #fff` on a `#fff` content layer.

- Recommendation: fix
- Decision: fix – make the inner content layer transparent (no shadow) in the checked state so the orange background shows; check 4.5:1 for the white label.
- Status: fixed

#### R4 · MAJOR · `frontend/src/views/RecipeFormView.vue` / `frontend/src/App.vue`
Going from `/#/recipes/new` directly to `/#/recipes/1/edit` (address bar, back/forward) keeps showing the empty "New recipe" form: the router reuses the same component instance and the form is set up only once. Reproduced at 390 and 1280 px.

- Recommendation: fix
- Decision: fix – re-create the form when the route changes (e.g. `<RouterView :key="$route.fullPath" />` in `App.vue`, or reload on route param change), with a Vitest test that navigates from new to edit.
- Status: fixed

#### R5 · MINOR · `frontend/src/views/RecipeFormView.vue`
On a new recipe no effort segment is selected; the mockups and the README show "Not set" selected for an empty effort. `null` as option value is probably not matched by `SelectButton`.

- Recommendation: fix
- Decision: fix – "Not set" is shown selected when effort is empty, on new and on edit; it still sends `null`. Add a test.
- Status: fixed

#### R6 · MINOR · `frontend/src/style.css:632`
At 390 px "Not set" wraps onto two lines and "Elaborate" is clipped: PrimeVue's inner content padding is larger than the mockup's.

- Recommendation: fix
- Decision: fix – reduce the inner padding so all four labels fit on one line at 390 px, as in `docs/design/issue-25-recipe-form/new.html`.
- Status: fixed
