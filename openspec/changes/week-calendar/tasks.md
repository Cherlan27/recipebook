Every task is test first: write the failing test (pytest with `TestClient`, Vitest with `mountWithPrimeVue` and mocked `fetch`), then the minimal code, then refactor. The mockups in `docs/design/issue-33-week-calendar/` (README, pages, `ux-review.md`) are the reference for texts, layout and states. Tests set the time explicitly (`vi.setSystemTime`), never read the real date. No task needs Docker; groups 8 and 10 need Chromium for Playwright. Commit after each group.

## 1. Decision record

- [x] 1.1 Write `docs/adr/0015-calendar-entries-outlive-recipes.md` (Status "Accepted"): name stored in the entry, `ON DELETE SET NULL`, rejected alternatives, no server clock (design D1, D3).

## 2. Storage

- [x] 2.1 Model `PlannedRecipe` in `app/models/planned_recipe.py`, imported in `app/models/__init__.py`: columns, unique (`recipe_id`, `date`), `ON DELETE SET NULL` (design D1). Scenario "Recipe row is deleted directly in the database".
- [x] 2.2 Alembic revision; scenario "Upgrade of a database with recipes"; the drift test stays green.

## 3. Plan API

- [x] 3.1 Scenarios "Week with entries", "Period without entries", "Invalid period": `app/api/routes/plan.py`, schemas in `app/schemas/plan.py`, included in the protected router of `main.py`.
- [x] 3.2 Scenarios "Several recipes on one day", "Same recipe twice on one day", "Unknown recipe or invalid date" (design D2).
- [x] 3.3 Scenarios "Entry is removed" and "Unknown entry".
- [x] 3.4 Scenarios "Recipe is renamed" (update in the transaction of `PUT /api/recipes/{id}`) and "Recipe is deleted" (design D1).
- [x] 3.5 Scenarios "Dates in ascending order" and "Recipe that was never planned": `GET /api/recipes/{id}/planned-dates` (design D3).
- [x] 3.6 Scenario "Without a session": the existing protection test covers the new routes; extend it if it does not.

## 4. Dates and API client

- [x] 4.1 `frontend/src/week.ts` (design D4): today, Monday of a date, days of a week, shift by weeks, parse of the `week` query, range text ("21 – 27 Dec 2026", "28 Dec – 3 Jan 2027"), day text with the year only if it is another one, last/next/upcoming, first free day. Test New Year, a leap day, both daylight saving changes, Sunday, and a time shortly before and after midnight in a zone east of UTC.
- [x] 4.2 `frontend/src/api/plan.ts`: read a period (with abort signal), add, remove (`404` counts as removed), planned dates of a recipe; `401` and an unreachable backend as in `recipes.ts`.

## 5. Navigation

- [ ] 5.1 Scenarios "Header content", "Navigation between the areas", "Navigation with unsaved input": links in `AppHeader.vue` with `aria-current`, route `/calendar` with a first `CalendarView.vue`.
- [ ] 5.2 Styles of the header from `calendar.css`: own row below 1024 px, equal columns for any number of areas, inside the header from 1024 px.

## 6. Toasts with an action

- [ ] 6.1 Scenario "Focus stops the time": component in the `message` slot of `<Toast>` in `App.vue` with its own timer (design D7). Toasts without an action keep their look and duration.

## 7. Calendar

- [ ] 7.1 Scenarios "Current week", "Week over New Year", "Back to the current week", "Address with a week", "Invalid week" (design D5).
- [ ] 7.2 Scenarios "Recipe is opened" and "Deleted recipe"; recipe links carry the week (design D6).
- [ ] 7.3 Scenarios "Backend not reachable", "Older answer arrives late", "Page becomes visible again", "Session has ended"; loading state with "Add" disabled.
- [ ] 7.4 Picker component: scenarios "Recipe is added", "Recipe is already planned", "Adding fails", "Picker states" (design D9).
- [ ] 7.5 Scenarios "Removed and undone", "Removing or undo fails", "Entry was already removed by another person", "Entry of a deleted recipe"; focus on "Add" afterwards (design D8).
- [ ] 7.6 Scenarios "Today is below the first screen" and "Back from a recipe" (design D6).
- [ ] 7.7 Styles from `calendar.css` for the week, the entries and the picker, with the existing tokens of `style.css`.

## 8. Browser checks of the calendar

- [ ] 8.1 `frontend/ui-checks/calendar.check.mjs` with a fixed browser clock (23 December 2026) and entries created through the API: scenarios "Layout at each width", "Keyboard", "Navigation layout", "Today is below the first screen", "Back from a recipe", "Removed and undone", contrast of the new texts, target sizes.

## 9. Recipe page

- [ ] 9.1 Scenarios "Last and next day", "Day in another year", "Planned days cannot be loaded".
- [ ] 9.2 Scenarios "Opened from the calendar" and "Opened from the overview".
- [ ] 9.3 Date dialog component: scenarios "Recipe is planned", "Day already has the recipe", "Suggested day", "Planning fails" (design D9).
- [ ] 9.4 Scenarios "Recipe is still planned" and "Recipe is not planned any more"; "Delete confirmed" and "Delete cancelled" stay green.
- [ ] 9.5 Styles of the plan row and the date dialog; on the phone one line with a quiet "Plan" button.

## 10. Browser checks of the recipe page

- [ ] 10.1 Extend `calendar.check.mjs`: date dialog at 320, 390 and 1280 px (nothing scrolls sideways, days at least 44 px high), focus on the chosen day at the start and back on "Plan" after Escape, marked days, delete dialog with planned days.

## 11. Documentation

- [ ] 11.1 arc42: chapter 05 (table, `plan.py`, `CalendarView.vue`, picker, date dialog, `week.ts`), chapter 08 (dates without time zone, today comes from the client, toasts with an action), chapter 09 (ADR 15).
- [ ] 11.2 `CLAUDE.md`: add the new model to the list in "Architecture".

## 12. Verification

- [ ] 12.1 Run `make check`; it passes twice in a row.
- [ ] 12.2 Run `make check-ui`; it passes.
