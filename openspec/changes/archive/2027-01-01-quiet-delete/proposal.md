## Why

"Delete" stands beside "Edit" with the same weight and a red border. Recipes are almost never deleted, and the button must not be hit by accident (Closes #54).

## What Changes

- The recipe page shows "Edit" and a button "⋯" ("More actions"). "Delete recipe" is the only entry of its menu. The button "Delete" is gone.
- A delete now needs two taps before the confirmation opens. The confirmation itself does not change.
- After "Keep recipe", Escape in the confirmation and a failed delete, the focus is on "⋯".
- On the phone "Edit" keeps its natural width instead of half of the row.
- New browser checks cover the menu. Existing tests and checks that press "Delete" open the menu first.

The look and the behavior are approved in `docs/design/issue-54-quiet-delete/` (mockups, README, UX review).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `recipe-ui`: the way to the delete confirmation, the focus after it, and the mockups that apply.

## Impact

- Frontend only: `RecipeDetailView.vue`, one new component, `style.css`, and tests and checks.
- No API, database, dependency or deployment change. No architecture decision, so no ADR. In arc42, one row of the building block view changes.
- Not part of this change: a trash or an undo after the delete.
