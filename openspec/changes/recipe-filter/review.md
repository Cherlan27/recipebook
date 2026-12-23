# Review: recipe-filter

## Round 1

Base `a5fe653` · Head `d2cc3b7` · 2026-12-23 · Reviewer: pi/qwen4

### Summary
Every scenario of the three delta specs is implemented and has a named test; `make check` is green and the migration, ADR 12 and arc42 chapters match the change. The findings are all MINOR: timer lifetimes around search and slider commits, and address values the UI cannot represent. No CRITICAL or MAJOR finding.

### Verification
| step | result |
|---|---|
| `make check` | ✅ backend 114 passed, frontend 176 passed (15 files), type-checked build, openspec 8 passed |
| `trail check` | ✅ no conflicts (PrimeVue 4 learning respected) |

### Findings

#### R1 · MINOR · `frontend/src/views/RecipeListView.vue:88`
The 300 ms search timer is never cleared on unmount. Type "sou" and click a card within 300 ms: the overview unmounts, then the timer fires `setSearch` → `router.replace({ query })`, which keeps the current path, so the detail address becomes `/recipes/1?q=sou`. Proof: no `onUnmounted` in the file; `replaceFilters` passes no path (line 145 area). Fix: `onUnmounted(() => clearTimeout(searchTimer))`.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R2 · MINOR · `frontend/src/views/RecipeListView.vue:145`
A pending search is lost when another filter change lands inside its 300 ms window. Type "sou", then remove a chip: the watch resets `searchText` to the address `q` (line 145), and the stale timer then commits the clobbered value, so the typed text silently disappears from the field. Proof: order of events read from `onSearchInput`/watch; no test covers the interleaving. Fix: keep the pending text, e.g. clear the timer in `replaceFilters`-triggered paths or merge `searchText` into the emitted query.

- Recommendation: defer — narrow window, no wrong data, only lost keystrokes
- Decision: fix
- Status: fixed

#### R3 · MINOR · `frontend/src/components/FilterPanel.vue:235`
`close()` (the "Show N recipes" button) clears the pending keyboard-commit timer, so a slider change made less than 300 ms before closing is silently dropped, while "×", Escape and the backdrop leave the timer running and apply it after close. The two close paths disagree. Proof: `close()` at line 235 vs the `#closebutton` template calling `closeCallback()` directly. Fix: commit instead of clearing in `close()`, or clear on every close path.

- Recommendation: skip — needs a sub-300 ms click after the last arrow key
- Decision: fix
- Status: fixed

#### R4 · MINOR · `frontend/src/recipeFilter.ts:151`
Hand-crafted address values with an open upper bound break the texts and the full-range rule. Probe (`esbuild` + `node` on the module): `parseQuery({effort:'1-'})` → text "Easy – undefined"; `kids:'5-'` → chip "Kids 5–null"; `time:'0-'` → chip "Any time" and count 1, yet `toApiParams` sends `time=0-`, which excludes recipes without a time, against "The full range SHALL send no range parameter". The UI never produces these; only a typed address does. Fix: treat `hi: null` as the top stop in `effortText`/`kidsText`/`chipLabel`, and map a full `time` range to `null` in `parseQuery`.

- Recommendation: fix — cheap, and the address is user-editable
- Decision: fix
- Status: fixed

#### R5 · MINOR · `frontend/src/components/FilterPanel.vue:150`
`onStopsInput` schedules a 300 ms commit on every slider event, including pointer drags, so holding a thumb still for more than 300 ms mid-drag fires a request before release; the spec says a pointer drag requests when the thumb is released. The value committed is the current thumb position, so the end state is correct and abort keeps churn bounded.

- Recommendation: skip — cosmetic extra request only
- Decision: fix
- Status: fixed

### Nits
- N1 · `backend/app/api/routes/recipes.py:82` — `(parsed := parse_range(param, raw)) is not None` is dead: `parse_range` returns or raises.
- N2 · Several new files lack a trailing newline (`tags.py`, `normalize.py`, `schemas/tag.py`, the migration, `test/setup.ts`, `useMinWidth.ts`).
- N3 · `frontend/src/views/RecipeListView.vue` — a duplicated tag in the address (`?tags=main&tags=main`) yields two chips with the same key; removing one removes both.

### Coordinator findings

Reviewer: claude/opus (coordinator check of the same diff)

#### R6 · MAJOR · `frontend/src/components/FilterPanel.vue:150`
Thumbs do not stay apart as the spec requires. `normalizeRange` sorts the pair, but PrimeVue's `Slider` keeps its `handleIndex`, so the moved thumb changes role after a crossing and pushes the other one along. Probe on the mounted panel (time stop indexes): "from" thumb at `[1,4]`, six times ArrowRight → `[4,4]`, `[4,5]`, `[5,5]`, `[5,6]`: the upper bound 60 min is lost. Equal thumbs `[4,4]`, "to" thumb three times ArrowLeft → `[3,4]`, `[3,3]`, `[2,3]` instead of `[1,4]`. A pointer drag takes the same path (`updateModel`). The existing test covers one step only. Fix: decide the moved bound once per drag or key sequence; it stops at the other bound, and from equal thumbs the direction chooses the bound. Test several consecutive steps, by key and by drag.

- Recommendation: fix
- Decision: fix
- Status: fixed (round 2: pointer drag fixed)

#### R7 · MINOR · `backend/app/api/routes/recipes.py:59`
`GET /api/recipes?time=99999999999999999999-` raises `OverflowError: Python int too large to convert to SQLite INTEGER` (`500`) instead of `422`. Proof: request through the test client. Fix: reject bounds above SQLite's integer range with `422`.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R8 · MINOR · `frontend/src/components/FilterPanel.vue:112`
A valid address range between the stops (`time=20-50`) sets the time slider to `[0,0]` (probe), and `commit()` writes all three ranges, so moving the effort slider changes the time filter to `0-0`. Fix: show the nearest stops and commit only the range that was changed.

- Recommendation: fix
- Decision: fix
- Status: fixed

## Round 2

Base `fafed5c` · Head `ec0d49f` · 2026-12-23 · Reviewer: claude/opus (coordinator check in Chromium against the running app)

R1 to R5, R7 and R8 are fixed. R6 is fixed for keys, not for a pointer drag: dragging the "from" thumb of 15–60 to 120 gives `time=60-120`, expected `60-60`.

- Decision: fix
- Status: fixed

#### R9 · CRITICAL · `frontend/src/App.vue:5`
`<RouterView :key="route.fullPath">` (from #25) re-creates the overview on every filter change, because the filters are part of the address. The panel closes after each quick pick, tag or slider change, the slider loses the focus, and the search field loses the focus after each request, so typing cannot go on after a pause. Unit tests mount the view without `App.vue` and miss it. Fix: key by `route.path`; the form is still re-created when the route changes (#25 R4).

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R10 · CRITICAL · `frontend/src/style.css:1030`
On the phone the panel shows no tags and no sliders: PrimeVue sets `height: 10rem` on a bottom drawer and only `max-height` is overridden. Fix: `height: auto` with `max-height: 88vh`, header and footer fixed, the content scrolls.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R11 · MAJOR · `frontend/src/components/FilterPanel.vue`
Both thumbs of a slider have the same accessible name ("Time"): `aria-labelledby` on `Slider` is passed to the handles and wins over their `aria-label`. The spec asks for "Time, from" and "Time, to". Fix: remove `aria-labelledby`.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R12 · MINOR · `frontend/src/style.css:1189`
The 28 px thumbs sit off the track centre and touch the tick labels: PrimeVue's margins are half of its own 20 px handle. Fix: margins of -14 px, spacing as in the mockup.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R13 · MAJOR · `frontend/src/components/FilterPanel.vue`
A click or tap on the slider bar gives a wrong filter. With 15–60, a click near 90 shows "From 15 min" and sends `time=15-`. PrimeVue has no active handle then and passes a value between two stops, which has no entry in the stop list; after a drag it moves the thumb that was dragged last. Fix: a bar click moves the nearest thumb to the nearest stop.

- Recommendation: fix
- Decision: fix
- Status: fixed
