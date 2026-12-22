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
- Decision: pending
- Status: open

#### R2 · MINOR · `frontend/src/views/RecipeDetailView.vue:54`
The delete `accept` callback is `async` and awaits `deleteRecipe(id)` with no error handling. When the backend does not answer, answers 5xx, or the recipe was deleted meanwhile (404), the rejection is unhandled: the dialog closes, no toast or message appears, and the user stays on the detail page with no feedback — while the form view handles the same failure with a visible message (`failSave` in `RecipeFormView.vue`). Proof: read lines 54–59; PrimeVue calls the callback without awaiting or catching. Fix: catch the error and show a failure message or toast, staying on the page.

- Recommendation: fix
- Decision: pending
- Status: open