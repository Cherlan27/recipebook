# Review: week-calendar

## Round 1

Base `4f6c2bf` (proposal; `origin/main` @ 4fb5e90) · Head 86b6ab1 · 2026-12-23 · Reviewer: claude/opus

### Summary
API, date logic, ADR and header are solid, but the calendar page has bugs that the green checks do not see. The page jumps to today after every load, a `401` in the picker is lost, the loading state is missing, and the picker does not match the mockup. Fix R4 and R12 before the first deploy: they change a migration that no database has yet.

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ 198 backend tests, 379 frontend tests, build, 10 specs (one run) |
| `make check-ui` | ✅ 88 checks |
| `trail check` | ⚠️ 1 conflict, `style.css:914` "sage button color". False positive: the toast action is white on the dark toast. Say so in the PR text |
| Own browser probes (built app, private port and database, clock 23 Dec 2026) | see findings; header with the 50-character name is correct at 320, 390, 768, 1023, 1024 and 1280 px; "Calendar" on the recipe page restores the scroll position |

Not a finding: `load()` does not hide a `401`, it is handled before the hint. Dates at midnight, New Year and daylight saving are correct and tested.

### Findings

#### R1 · MAJOR · `frontend/src/views/CalendarView.vue:122`
Every load runs `afterLoad()`, which scrolls to today. The spec wants this only when the calendar opens and on "Today". When the user adds a recipe to a day above today, undoes a removal, or returns to the tab, the page jumps away from where they work.
Proof (390 px, full Monday and Tuesday): add on Monday moves `scrollY` 0 → 606; `visibilitychange` moves it 0 → 660.
Fix: position the page only after the first load of a week and on "Today"; reloads keep the position. Add a browser check.

- Recommendation: fix — hits normal planning on the phone
- Decision: fix
- Status: fixed

#### R2 · MAJOR · `frontend/src/components/RecipePickerDialog.vue:56`
A `401` in the picker is thrown as an unhandled rejection. The picker then says "There are no recipes yet. Create one first". The scenario "Session has ended" requires the login page for any calendar request; its test covers only the week request.
Proof: probe with `401` on `/api/recipes`: address stays `/calendar`, this text is shown, page error "No valid session". Other unexpected errors show the same wrong text.
Fix: emit `unauthenticated` like `RecipePlanDialog`, show the load error for all other failures, test both.

- Recommendation: fix — contradicts a scenario and tells the user their recipes are gone
- Decision: fix
- Status: fixed

#### R3 · MAJOR · `frontend/src/views/CalendarView.vue:376`
The calendar has no loading state, only "Add" is disabled. While a week loads it looks like an empty week. Spec: "SHALL show a loading state"; mockup `states.html` no. 2 has a skeleton per day and `aria-busy`. Task 7.3 is ticked, but its test checks only the disabled buttons.
Proof: slow answer after "Next week": 0 skeletons, 0 `aria-busy`, 0 entries.
Fix: skeletons and `aria-busy` while the shown week has no data yet; a reload of the same week keeps its entries.

- Recommendation: fix — missing requirement, false tick
- Decision: fix
- Status: fixed

#### R4 · MAJOR · `backend/app/models/planned_recipe.py:25`
The entry stores a copy of `time_minutes`. Design D1 has no such column, and `PUT /api/recipes/{id}` updates only the name. When the time of a recipe is edited, its entries show the old time for good. A direct delete in the database also leaves the time, but the spec wants `null` there too.
Proof: plan Curry (40 min), set it to 99 min by `PUT`: the calendar still shows "40 min". `test_plan_model.py` does not check the time after the direct delete.
Fix: drop the column from model, migration, ADR 15 and arc42; read the time with an outer join on `recipes`. Test both cases.

- Recommendation: fix — wrong data, and cheap only before the first deploy
- Decision: fix
- Status: fixed

#### R5 · MAJOR · `frontend/src/components/RecipePlanDialog.vue:171`
The error is in a `v-else-if` behind the day info. If the chosen day already has another recipe, a failed "Plan" shows nothing. The test for "Planning fails" uses an empty day only; mockup state 11 shows both texts.
Proof: Curry on the 23rd, `POST` answers 500: the dialog shows only "Today: Curry is planned too."
Fix: show the error in its own element, clear it when another day is chosen, test with a day that has a recipe.

- Recommendation: fix — contradicts the scenario "Planning fails"
- Decision: fix
- Status: fixed

#### R6 · MAJOR · `frontend/src/components/RecipePickerDialog.vue:96`
The picker does not match `add.html`. PrimeVue's own header is still rendered, so there are two close buttons, one alone at the top left. PrimeVue's content padding stays. On the phone the picker floats (375 × 646 px at 390 px) instead of filling the screen. The date dialog on the phone also ends at 90 % of the height (PrimeVue `max-height`).
Proof: probe screenshots at 390 and 1280 px; 2 close buttons counted. The committed picker screenshot is taken after Escape, so nobody saw it.
Fix: `:show-header="false"`, remove the content padding, full screen below 640 px for both dialogs. Check both in `ui-checks`, with the picker open.

- Recommendation: fix — task 7.7 is ticked, the layout is visibly wrong
- Decision: fix
- Status: fixed

#### R7 · MAJOR · `frontend/src/views/CalendarView.vue:264`
An entry disappears only after the server has answered. Spec and D8 say "at once". On a slow connection nothing happens after the tap, and a second tap sends a second `DELETE`, whose `404` counts as removed.
Proof: `DELETE` delayed by 700 ms: the entry is still there after 300 ms; a double tap gives two "removed" toasts with "Undo".
Fix: take the entry out before the request; on failure load the week again, as now. Abort a week request that is still running, so that its older answer cannot bring the entry back.

- Recommendation: fix — contradicts the requirement
- Decision: fix
- Status: fixed

#### R8 · MINOR · `frontend/src/views/CalendarView.vue:149`
Requests and the scroll memory outlive the view. When the user removes an entry, opens a recipe and then presses "Undo" there, the unmounted view loads and uses up the memory: "Calendar" then opens at 0 instead of 300 (probe). By reading: a late `401` can likewise redirect from another page. The memory also survives calendar → recipe → "Recipes" → "Calendar": the old position 1040 returns instead of today (probe), against D6.
Fix: on unmount abort the request and block later loads and scrolling; "Undo" itself must still work. Use the memory only when the calendar is entered from a recipe.

- Recommendation: fix — small, and it breaks "Back from a recipe"
- Decision: fix
- Status: fixed

#### R9 · MINOR · `frontend/src/components/ToastActionMessage.vue:87`
Pointer and focus share one `paused` flag. When "Undo" has the focus and the pointer passes over the toast, `mouseleave` starts the time again and the toast closes under the focus. Spec: the time stops while the toast has the pointer or the focus.
Proof: probe with a real clock: after 12 s the focused toast is still there without the pointer, and gone with it.
Fix: two flags, paused while one of them is set; add the test.

- Recommendation: fix — few lines, accessibility rule U2
- Decision: fix
- Status: fixed

#### R10 · MINOR · `frontend/src/components/RecipePlanDialog.vue:159`
The month view starts on Sunday; the mockups `plan.html` and `plan-taken.html` and the calendar start on Monday. When a user picks the last column as Sunday, they plan Saturday.
Proof: `plan-dialog-390.png`, first column "Su". No `firstDayOfWeek` is set.
Fix: set the PrimeVue locale `firstDayOfWeek: 1` and check the first column.

- Recommendation: fix — one setting, differs from the approved mockup
- Decision: fix
- Status: fixed

#### R11 · MINOR · `frontend/src/views/RecipeDetailView.vue:120`
When a recipe is planned for exactly three days from today on, the delete dialog says "and 1 more days" (probe). The test covers only several further days.
Fix: "1 more day", with a test.

- Recommendation: fix — one word
- Decision: fix
- Status: fixed

#### R12 · MINOR · `backend/app/models/planned_recipe.py:21`
SQLite gives the highest `id` again after its row was deleted. When A has an old week open, B removes the newest entry and plans something else, then A's "Remove" deletes B's new entry and names the old one.
Proof: stale "Curry" had id 1; after B's change id 1 was "Lasagne" on the 25th. "Remove" on Curry deleted Lasagne; the toast said "Curry removed".
Fix: `sqlite_autoincrement=True` in the model and the same migration, with a test that ids are not used again.

- Recommendation: fix — silent loss in a shared plan, cheap before the first deploy
- Decision: fix
- Status: fixed

#### R13 · MINOR · `frontend/src/views/CalendarView.vue:131`
`load()` turns every failure into "The backend is not reachable", also an error in `afterLoad()` or in reading the answer, and logs nothing. When a later change breaks `afterLoad()`, users see a false cause, and `make check-ui` finds no page error.
Proof: read; `afterLoad()` is awaited inside the same `try`.
Fix: move `afterLoad()` out of the `try` and log failures that are not `BackendUnavailableError` with `console.error`.

- Recommendation: fix — small, best done together with R1
- Decision: fix
- Status: fixed

#### R14 · MINOR · `frontend/src/views/CalendarView.test.ts:316`
Some tests pass without proving their scenario, so a regression would stay green. The behavior itself is correct today (read or probed).
"Page becomes visible again" counts requests only, not the new recipe or the new "today". "Back from a recipe" never uses the link "Calendar" (`calendar.check.mjs:256`). "Navigation layout" runs at 390 and 1280 px as "Anna", not at all five widths with a long username.
Fix: extend these three checks.

- Recommendation: fix — the scenarios name these cases
- Decision: fix
- Status: fixed

### Nits

Decision for N1, N2 and N3: fix.
- N1 · `frontend/src/views/CalendarView.vue:286` — for today the toast reads "removed from Today."; lowercase "today" as in the delete dialog reads better.
- N2 · `frontend/src/week.ts:95` — the comment promises "29 Dec 2025 – 4 Jan 2026"; code and test give "29 Dec – 4 Jan 2026".
- N3 · `frontend/src/components/ToastActionMessage.vue:17` — `@primevue/icons` is imported but is only an indirect dependency; list it in `package.json`.

## Round 2

Scope: fix commits `d267d1d..bb9d137` · 2026-12-23 · Reviewer: coordinator (claude/opus)

`make check` passed twice (201 backend, 395 frontend tests), `make check-ui` passed (92 checks), no test was weakened. Browser probes and screenshots show four rests of the fixes for R6, R7 and R8. They follow the decisions of round 1.

### Findings

#### R15 · MAJOR · `frontend/src/views/CalendarView.vue:319`
`doRemove` aborts the running week request, but starts no new one. "Try again" in a toast can run while another week is loading; that week then never loads.
Proof: the removal of an entry fails, press "Next week" with a slow answer, press "Try again" while it loads: 7 skeletons stay for good, without an error.
Fix: after the removal, load the shown week again if a request was aborted or the shown week has no data.

- Recommendation: fix — new with the fix for R7
- Decision: fix
- Status: fixed

#### R16 · MAJOR · `frontend/src/views/CalendarView.vue:351`
"Undo" and "Try again" belong to the view that made the toast. After calendar → recipe → "Calendar" a new view is shown; "Undo" adds the recipe on the server, but the calendar does not show it. Spec: after "Undo" the day shows the recipe again.
Proof: remove "Curry", open "Lasagne", go back with "Calendar", press "Undo": the server has "Curry", the calendar does not.
Fix: after such a change the calendar that is open now loads its week again, for example through a module-level counter that the view watches. An unmounted view still loads, scrolls and redirects nothing.

- Recommendation: fix — new with the fix for R8, contradicts "Removed and undone"
- Decision: fix
- Status: fixed

#### R17 · MINOR · `frontend/src/views/CalendarView.vue:241`
The remembered position is used whenever its week is shown for the first time, also by paging. Design D6 wants it only when the calendar is entered from a recipe.
Proof: open a recipe in the week of 2 November, enter the calendar at the week of 9 November, press "Previous week": the page jumps to 280.
Fix: the first placement of a view uses the memory or drops it; later placements never use it.

- Recommendation: fix — rest of R8
- Decision: fix
- Status: fixed

#### R18 · MINOR · `frontend/src/style.css` (`.p-dialog.picker-back`)
From 640 px on, the picker is as wide as its content (333 px in the check, 480 px in `add.html`), so its width changes while searching. The square corners of `.picker` cover the rounded corners of the dialog.
Proof: `calendar-picker-open-1280.png` next to `add.html` at 1280 px.
Fix: width 480 px from 640 px on, at most the screen width; clip the content at the rounded corners.

- Recommendation: fix — rest of R6
- Decision: fix
- Status: fixed
