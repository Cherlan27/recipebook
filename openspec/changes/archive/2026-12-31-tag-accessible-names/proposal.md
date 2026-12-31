## Why

Screen readers announce "object Object" instead of the tag name in both tag fields (Closes #35). Measured in the browser on 2026-12-31: every suggestion, the "Add new tag" row and every chosen tag has `aria-label="[object Object]"`, in the recipe form and in the filter panel.

The cause is one wrong prop. Both fields pass `field="label"` to the PrimeVue `AutoComplete`. PrimeVue 4 ignores it and reads `optionLabel`. Without it, the component uses the whole object as the label.

## What Changes

- `RecipeFormView.vue` and `FilterPanel.vue` pass `optionLabel="label"` instead of `field="label"`.
- Suggestions and chosen tags get the tag name as accessible name. The row for a new tag gets its visible text, for example "Add new tag “ma”".
- The use count of a suggestion ("4 recipes") stays visible but is not part of the accessible name, as the issue asks for the tag name.
- New browser checks cover both fields and fail without the fix.
- The look and the behavior of the fields do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `recipe-ui`: the requirements for the tag input of the form and for the "Other tags" field name the accessible names of suggestions and chosen tags.

## Impact

- Frontend only: two attributes and one new file in `frontend/ui-checks/`.
- No API, database, dependency or deployment change. No architecture decision, so no ADR and no arc42 change. No mockups, because nothing visible changes.
