## Context

See proposal.md for the motivation. All UI rules, texts and states are in `docs/design/issue-33-week-calendar/` (README, pages, `ux-review.md`). Constraints: SQLite with foreign keys on, hash routing (ADR 9), state in the views without Pinia (ADR 3), PrimeVue 4 (ADR 11). `App.vue` re-creates the view when the path changes, but not when only the query changes. The server runs in UTC, the users do not.

## Goals / Non-Goals

**Goals:** a history without gaps; no clock on the server; date logic that Vitest can test without a browser.

**Non-Goals:** live updates between devices, paging, keeping the way back to the calendar after editing the recipe, restoring the order of entries on undo.

## Decisions

**D1 – Entries keep the recipe name (ADR 15).** Table `planned_recipes`: `id`, `date` (`Date`), `recipe_id` (nullable, `ON DELETE SET NULL`), `recipe_name` (text, not null), unique on (`recipe_id`, `date`). `PUT /api/recipes/{id}` updates `recipe_name` of its entries in the same transaction, so the name is right even if the recipe row is deleted directly in the database. Rejected: cascade (gaps in the history), forbidding the delete, soft delete of recipes (touches list, search, tags and numbers).

**D2 – Adding is idempotent.** `POST /api/plan` inserts with `ON CONFLICT DO NOTHING` and answers `201` for a new entry and `200` with the stored entry if it exists. Two people adding the same recipe both succeed. Rejected: `409`, because the wanted state is already there.

**D3 – The client decides what "today" is.** The API takes and returns plain dates (`YYYY-MM-DD`). `GET /api/recipes/{id}/planned-dates` answers all dates of a recipe in ascending order; the client derives last, next, the dots in the date dialog and the hint in the delete dialog. Rejected: a `today` parameter or the server clock, which is in UTC.

**D4 – Date logic in `frontend/src/week.ts`.** Pure functions on `YYYY-MM-DD` strings: today, Monday of a date, days of a week, shift by weeks, range text, day text, last/next/upcoming. Never `new Date('YYYY-MM-DD')`, which is parsed as UTC and shifts the day. Tests set the system time.

**D5 – The week is in the query: `/calendar?week=2026-12-21`.** Any date means its week; a missing or invalid value means the current week. Paging uses `router.replace`, so the browser's back button leaves the calendar. The latest request wins, as in the overview: abort plus sequence number; a change of the user also makes older answers void.

**D6 – Way back from a recipe.** Calendar links open `/recipes/5?week=2026-12-21`; with a valid `week` the recipe page shows the link "Calendar" to that week. The calendar remembers week and scroll position in a module variable when it leaves for a recipe, and restores it after loading when it is entered from a recipe with the same week. Otherwise it scrolls to today if today is not fully visible. Rejected: `scrollBehavior`, because the content is loaded later.

**D7 – Toasts with an action own their timer.** PrimeVue 4.5 pauses `life` only under the pointer, not on focus. Toasts with an action are sent without `life`; a component in the `message` slot of `<Toast>` shows the button, counts 10 seconds, pauses on pointer and focus, and closes the toast. Toasts without an action stay as they are.

**D8 – Removing.** The entry disappears at once; if the request fails, the week is loaded again and a toast offers "Try again". A `404` counts as removed. "Undo" adds the same recipe to the same day again. An entry of a deleted recipe cannot be added again, so removing it asks first and offers no undo.

**D9 – Picker and date dialog are PrimeVue `Dialog`.** The picker uses `fetchRecipes({ q })` with the 300 ms delay of the overview, so the search rules are the same, and sorts by name. The date dialog uses the inline `DatePicker` with its `date` slot for the dots.

## Risks / Trade-offs

- [The stored name could drift from the recipe] → only one place renames recipes; a test covers it.
- [Large change for one issue] → task groups are independent commits: API first, then the calendar, then the recipe page.
- [Date bugs around midnight, New Year and daylight saving] → D4 with tests for these days.
