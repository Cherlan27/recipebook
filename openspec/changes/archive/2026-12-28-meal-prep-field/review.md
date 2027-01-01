# Review: meal-prep-field

## Round 1

Base `5abe928` (merge base with `origin/main`: `1d0a982`) · Head `6a70971` (`73e0ad2` before the local commits lost a wrong co-author line; same content) · 2026-12-28 · Reviewer: claude/opus

### Summary
The code does what the specs, the design and the mockups ask for; no defect was found in the app itself.
Four tests claim a part of a scenario that they do not check. The fixes are in tests only.

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ 357 backend tests, 516 frontend tests, build, 14 OpenSpec items |
| `npm run check-ui` (the script of `make check-ui`, on the build of `make check`) | ✅ 136 checks, 5 of them `meal-prep` |
| `trail check` | exit 1 with 2 conflicts, both false: it matches the words "button color" (`style.css:142`) and "mark recipe" (`RecipeDetailView.vue:304`), not the ideas that were ruled out. Say so in the pull request. |
| Migration probe (temporary database) | ✅ the upgrade rejects NULL and 2; after the downgrade all columns and constraints are as before |
| Browser probe | ✅ hit area 44 px high, a tap 6 px above the switch toggles it; at 320, 390, 768 and 1280 px the mark, six tags and a long source do not scroll sideways |

### Findings

#### R1 · MAJOR · `backend/tests/test_recipe_model.py:110`
Scenario "Value outside yes and no" says that the database rejects 2 **or empty**. The test binds the text `"NULL"`, not an empty value, so the CHECK rejects it and NOT NULL is never tested.
Failure: when NOT NULL gets lost, all tests pass, and SQLite accepts NULL in `CHECK (meal_prep IN (0, 1))`.
Proof: with `meal_prep` nullable in the model and in the migration, all 357 backend tests still pass (reverted).
Fix: use `None` instead of `"NULL"`.

- Recommendation: fix — one word, and task 1.1 names this scenario
- Decision: fix
- Status: fixed

#### R2 · MAJOR · `frontend/ui-checks/meal-prep.check.mjs:76`
Scenario "Pointer, touch and keyboard" asks for a hit area of at least 44 px. The check computes `box.height + 16`: it assumes the `::after` area and does not measure it. It also uses `click()` where the scenario says "taps".
Failure: when the `::after` rule in `style.css` gets lost, the hit area is 28 px and the check passes.
Proof: the same check passes with `.switch::after { content: none }` injected.
Fix: tap 7 px above and 7 px below the switch with `page.touchscreen.tap()` and expect a new state each time; use `tap()` for the switch, the name and the hint.

- Recommendation: fix — the height that the spec asks for is not measured
- Decision: fix
- Status: fixed

#### R3 · MAJOR · `frontend/ui-checks/meal-prep.check.mjs:239`
Scenario "Contrast of the switch and the mark" asks for 3:1 "on and off". The check reads the color directly after the click, when the transition of 0.15 s still shows "off". So "off" is measured twice and "on" is not measured.
Failure: an "on" color with too little contrast passes.
Proof: directly after a click the color is `rgb(125, 139, 120)` (off), 400 ms later `rgb(79, 107, 74)` (on). The check passes with `.switch:checked { background: #fff }` injected.
Fix: wait until the animations have ended before measuring, as `colors.check.mjs:62` does.

- Recommendation: fix — "on" is a named part of the scenario
- Decision: fix
- Status: fixed

#### R4 · MINOR · `frontend/ui-checks/meal-prep.check.mjs:103`
Scenario "Layout of the mark at each width" needs a recipe with six tags **and a source**. The comment in line 95 says so, but the recipe has no source.
Failure: when a later change to `.meta-row` makes the source too wide beside the mark and the tags at 320 px, this check passes.
Proof: `createRecipe` in this file sends no `source_url`. The browser probe with a source shows that the layout is correct today.
Fix: give `createRecipe` a source and use it for this recipe.

- Recommendation: fix — small, and in the same file as R2 and R3
- Decision: fix
- Status: fixed

### Nits
- N1 · `backend/tests/test_real_migrations.py:190` — the comment says that the recipes keep their values, but the test only counts the rows. Decision: fix. Fixed.
- N2 · `frontend/src/components/SwitchField.vue:48` — no newline at the end of the file; the same in `SwitchField.test.ts`. Decision: fix. Fixed.
