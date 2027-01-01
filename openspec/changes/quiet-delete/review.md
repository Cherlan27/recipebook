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
- Decision: pending
- Status: open

#### R2 · MAJOR · `frontend/src/components/RecipeMenu.test.ts:146`
The test "removes the pointerdown listener when the component unmounts" passes without the code it tests, so that part of task 1.1 is ticked but not covered.
Cause: the spies on `document` are never restored. The test finds the listener of the test before it, and that one was removed.
Proof: without `onBeforeUnmount(removeOutsideListener)` all 10 tests pass. With `vi.restoreAllMocks()` in `afterEach` this test fails without that line and passes with it.
Fix: add `vi.restoreAllMocks()` to `afterEach` (line 21). The component itself is correct.

- Recommendation: fix — one line, already tried
- Decision: pending
- Status: open

#### R3 · MINOR · `frontend/ui-checks/recipe-menu.check.mjs:231`
Two values of the layout check cannot catch what they name. `natural` compares the row with the sum of its own parts. `backOneLine` (line 236) counts the boxes of a flex element, which is always 1; the page also shows "All recipes", not "Calendar" as the comment says.
Failure: when a later style stretches "Edit" over the free width again, the check stays green. Proof: with `flex: 1` on the row and on "Edit", "Edit" is 204 px instead of 88 px and `natural` is still true.
The app is correct today: "Edit" is 88 px wide at 320 and 390 px.
Fix: compare the width of "Edit" with its `max-content` width; count the lines of the back link with a `Range` over its text, on a page opened with `?week=`.

- Recommendation: fix — small, and R1 and R2 need a fix round anyway
- Decision: pending
- Status: open
