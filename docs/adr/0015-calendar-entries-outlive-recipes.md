# 15. Calendar entries outlive their recipes

Date: 2026-12-23

## Status

Accepted

## Context

The week calendar (issue #33) is plan and history in one: past entries stay as the record of what was cooked. If entries were deleted with their recipe, the history would get gaps, and a recipe cooked once could never be deleted again. The product owner wants entries to survive the deletion of their recipe. The server runs in UTC and the users do not, so "today" and the week boundaries must not depend on a server clock.

## Decision

- **The entry stores the recipe name.** Table `planned_recipes` (model `PlannedRecipe`) has `id`, `date` (a plain `Date`, no time), `recipe_id` (nullable foreign key) and `recipe_name` (text, not null). The time is not stored: the API reads `time_minutes` from the recipe with an outer join, so entries always show the current time, and a deleted recipe answers `null` there. `PUT /api/recipes/{id}` updates the `recipe_name` of the entries of that recipe in the same transaction, so the entries always show the current name, even when the recipe row is changed or deleted directly in the database. The table uses `sqlite_autoincrement`, so the id of a deleted entry is never reused: a stale view cannot delete a new entry with the same id.
- **Deleting a recipe keeps the entries.** The foreign key is `ON DELETE SET NULL`: the entries remain with their last name, `recipe_id` `null` and no time, and the database enforces this for a delete that bypasses the API. Rejected: cascade delete, which leaves gaps in the history; forbidding the delete, which would make a cooked recipe permanently undeletable; a soft-delete flag on recipes, which would touch list, search, tags and recipe numbers.
- **A recipe is planned at most once per day.** Unique on (`recipe_id`, `date`); adding the same recipe twice answers with the stored entry instead of failing, so two people can add it safely.
- **The client decides what "today" is.** The API takes and answers plain dates (`YYYY-MM-DD`) and has no clock; `GET /api/recipes/{id}/planned-dates` answers all dates of a recipe, and the client derives "Last planned", "Next planned" and the marks in the date dialog. Rejected: a `today` query parameter or the server clock, which would be in UTC and mark the wrong day for users east or west of it.

## Consequences

- The history is complete: deleting a recipe changes the calendar entry only into a plain text entry ("Recipe deleted"), which can still be removed from its day.
- The stored name can drift from the recipe name only outside the API; one place (the recipe update) keeps the entries in sync, and a test covers it.
- Entries of deleted recipes cannot be added again, so removing one asks first and offers no undo.
- Frontend date logic lives in pure functions on `YYYY-MM-DD` strings (`frontend/src/week.ts`), tested against New Year, leap days, daylight saving changes and midnight.