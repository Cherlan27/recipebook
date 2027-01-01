# Review: quiet-delete

## Round 1

Base `origin/main` @ 255967d · Head 13e55ef · 2027-01-01 · Reviewer: claude/opus

### Summary
The menu, the focus after the confirmation and the layout match the spec, the design and the mockups. The focus rule puts the user on "⋯", and there the closed menu blocks the arrow keys, Home and End (R1). One ticked test of task 1.1 proves nothing (R2).

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ 398 backend tests, 527 frontend tests, build, 15 specs valid |
| `node scripts/checkUi.mjs` on the `dist/` of that build | ✅ 148 checks, 7 of them in `recipe-menu` |
| `trail check` | exit 1, two hits, both false: `style.css:576` and `RecipeDetailView.vue:235` only share words with learnings about sage buttons and about blocking a delete. The PR description must say so. |
| screenshots `recipe-menu-*` (all but `detail-1280`) against the mockups | ✅ match; the wide confirmation on the desktop is the same on `main` and not part of this issue |

### Findings

#### R1 · MAJOR · `frontend/src/components/RecipeMenu.vue:39`
`onKeydown` is also on the button "⋯" (line 78) and does not ask if the menu is open. It calls `preventDefault` for the arrow keys, Home and End when the menu is closed.
Failure: the user presses "Keep recipe" or Escape, the focus is on "⋯" as specified, and these keys no longer scroll the recipe. This also hits mouse users.
Proof: browser probe at 390 x 400 px, scroll position after ArrowDown, then End. Focus on "Edit": 40, 159. Focus on "⋯": 0, 0. After "Keep recipe": 0, 0.
Fix: return at the start of `onKeydown` when the menu is closed, and add a test for it. Tried: the 10 existing menu tests still pass.

- Recommendation: fix — every cancelled delete ends in this state
- Decision: fix
- Status: fixed

#### R2 · MAJOR · `frontend/src/components/RecipeMenu.test.ts:146`
The test "removes the pointerdown listener when the component unmounts" passes without the code it tests, so that part of task 1.1 is ticked but not covered.
Cause: the spies on `document` are never restored. The test finds the listener of the test before it, and that one was removed.
Proof: without `onBeforeUnmount(removeOutsideListener)` all 10 tests pass. With `vi.restoreAllMocks()` in `afterEach` this test fails without that line and passes with it.
Fix: add `vi.restoreAllMocks()` to `afterEach` (line 21). The component itself is correct.

- Recommendation: fix — one line, already tried
- Decision: fix
- Status: fixed

#### R3 · MINOR · `frontend/ui-checks/recipe-menu.check.mjs:231`
Two values of the layout check cannot catch what they name. `natural` compares the row with the sum of its own parts. `backOneLine` (line 236) counts the boxes of a flex element, which is always 1; the page also shows "All recipes", not "Calendar" as the comment says.
Failure: when a later style stretches "Edit" over the free width again, the check stays green. Proof: with `flex: 1` on the row and on "Edit", "Edit" is 204 px instead of 88 px and `natural` is still true.
The app is correct today: "Edit" is 88 px wide at 320 and 390 px.
Fix: compare the width of "Edit" with its `max-content` width; count the lines of the back link with a `Range` over its text, on a page opened with `?week=`.

- Recommendation: fix — small, and R1 and R2 need a fix round anyway
- Decision: fix
- Status: fixed

## Round 2

Base `aa3f866` (fix commits only) · Head d2780a1 · 2027-01-01 · Reviewer: claude/opus

### Summary
R1 and R2 are fixed, and their tests fail without the fix. The "Edit" part of R3 is fixed too; its back link part still cannot fail from a normal wrap (R4, MINOR). The fixes broke nothing: the open menu, the focus after the confirmation and the other callers of `openDetail` behave as before.

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ 397 backend tests, 1 skipped (`test_recipe_import.py:539`, not in this diff: it skips where the system cannot create symbolic links), 528 frontend tests, build, 15 specs valid |
| `node scripts/checkUi.mjs` on the `dist/` of that build | ✅ 148 checks, 7 of them in `recipe-menu` |
| `trail check` | exit 1, the same two false hits as in round 1 |
| R1: guard removed from `onKeydown` | ✅ only the new test fails |
| R1: browser at 390 x 400 px, scroll position after ArrowDown, End, Home | ✅ closed menu and after "Keep recipe": 40, 159, 0; open menu: 0, 0, 0 with the focus on the entry or on "⋯"; Escape on "⋯" still closes the open menu |
| R2: `onBeforeUnmount(removeOutsideListener)` removed | ✅ the unmount test fails; without `vi.restoreAllMocks()` it passes again, so that line is the fix |
| R3: "Edit" stretched by `flex: 1`, by `width: 204px` and by the old two-column grid | ✅ the layout check fails at all four widths |

### Findings

#### R4 · MINOR · `frontend/ui-checks/recipe-menu.check.mjs:222`
`backOneLine` now counts lines correctly, but the page is opened with `?week=`, where the link is the single word "Calendar". One word has no place to wrap. The label that can wrap is "All recipes", and no width checks it. Round 1 suggested `?week=`, so this comes from the review, not from the fixer.
Failure: when the row beside the link grows to about 180 px, "All recipes" wraps at 320 px and the check stays green. Proof: with `.detail-actions { width: 180px }` "All recipes" has 2 lines, "Calendar" has 1, and the layout check passes.
The app is correct today: both labels have 1 line at 320 px. No spec scenario names the back link.
Fix: measure the lines on the page without `?week=` as well.

- Recommendation: skip — the app is correct and no scenario asks for it
- Decision: pending
- Status: open

### Nits
- N1 · `frontend/src/components/RecipeMenu.test.ts:64` — the comment says "A closed menu never scrolls the page on its own"; the test shows that a closed menu does not block the scroll keys.
