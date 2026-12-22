# Review: recipe-styling

## Round 1

Base `origin/main` @ 7e0b797 · Head f7056b6 (implementation `ed2c4a9..HEAD`) · 2026-12-22 · Reviewer: pi/qwen4

### Summary
The implementation follows the delta spec, the design decisions D1–D7 and the approved mockups: cards with tiles and `–` for missing values, effort as a word, PrimeVue Tabs/Tag/Button, light-only theme, retry button, styled states. Every spec scenario has a named test, no test was deleted or loosened without a task asking for it, and `make check` passes. No findings; the change is mergeable after the manual acceptance by the product owner.

### Verification
| step | result |
|---|---|
| `make check` | ✅ 69 backend tests, 58 frontend tests (11 files), 8 openspec items |
| `grep -rn "prefers-color-scheme" frontend/src/` | ✅ no match (task 6.2) |
| `npm run build` (via `make check`) | ✅ no warning about a missing PrimeVue component (task 6.2) |
| extra check: backend layering (ADR 0006) | ✅ no backend files in the diff |
| extra check: deterministic tests | ✅ no `Date.now`/`new Date`/`setTimeout` in the frontend diff (grep, no match) |

Scenario-to-test map (all pass): overview order/tiles/tags — `RecipeListView.test.ts` "shows one card per recipe in the returned order…"; required-fields card with `–` — "shows a dash in all tiles and no tags…"; effort words — "shows effort 1, 2, 3 and null…"; rating 7/10, 0/10, unrated `–` — the three Kids tests in both view test files; `effortWord`/`tileValue` — `display.test.ts`; detail all/required fields, tabs on phone, tab switch, side by side on desktop, steps-only without tabs — `RecipeDetailView.test.ts`; unknown recipe, 500 hint — existing tests kept; Try again — "requests the list again and shows the card…"; layout scenario is the manual acceptance (deferred to the product owner, as the spec says).

Checked and dropped: hint texts differ from the mockup copy on purpose (design D7, task 4.2/5.4); step texts now contain the number (`1Boil water`) because task 5.3 asks for step numbers as real text; PrimeVue `Tabs` gives the arrow-key operation the spec asks for (component library, not own code); `useMinWidth` keeps its `change` listener, but each call gets a fresh `MediaQueryList`, so nothing leaks.

### Findings

None.

### Nits
- N1 · `frontend/src/display.ts:24`, `theme.ts:28`, `useMinWidth.ts:14`, `test/mountWithPrimeVue.ts:28`, `test/setup.ts:7`, both views, `style.css:394` — new and touched files end without a newline (`\ No newline at end of file` in the diff); add trailing newlines when convenient.