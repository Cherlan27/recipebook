## Why

The app knows the recipes but not when they are cooked. The family wants to plan the week in the app and look up later what there was. Closes #33.

## What Changes

- New calendar page: one week from Monday to Sunday, any number of recipes per day, one plan shared by all accounts. Past days work like other days, so the calendar is also the history.
- Recipes are added to a day through a recipe search and removed with "Undo".
- New API under `/api/plan`: read a period, add an entry, remove an entry. `GET /api/recipes/{id}/planned-dates` answers the days of one recipe.
- Entries survive the deletion of their recipe: they keep its name and lose the link (ADR 15).
- The header gets a navigation with "Recipes" and "Calendar". On phone and tablet it is a second row that also has room for a later shopping list.
- The recipe page shows "Last planned" and "Next planned" and can plan the recipe for a date. The delete dialog says when the recipe is still planned.
- Look, texts and states follow the approved mockups in `docs/design/issue-33-week-calendar/`.

Not included: shopping list, month view, drag and drop, meals per day, servings per entry, free text entries, plans per person.

## Capabilities

### New Capabilities
- `meal-plan-api`: storing, reading, adding and removing planned recipes, and what happens to them when a recipe is renamed or deleted.
- `calendar-ui`: the calendar page with the week, adding, removing, undo and its states.

### Modified Capabilities
- `login-ui`: the header also holds the navigation; its layout follows the new mockups.
- `recipe-ui`: planned days and "Plan" on the recipe page, the way back to the calendar, and the hint in the delete dialog.

## Impact

- Backend: new table with an Alembic migration (existing data stays), new model, schemas and route module; renaming a recipe also updates its entries.
- Frontend: new view, route `/calendar`, new components for the picker and the date dialog, changes in `AppHeader.vue`, `App.vue`, `RecipeDetailView.vue`.
- No new dependency. No breaking API change.
- Documentation: ADR 15, arc42 chapters 05, 08 and 09.
