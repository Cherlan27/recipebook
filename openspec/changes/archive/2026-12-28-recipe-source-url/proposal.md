## Why

Some recipes come from a website. Today there is no place for the address, so the original is hard to find again. Closes #44.

## What Changes

- A recipe can have one optional source: a web address.
- The create, replace and detail answers of the recipe API carry `source_url`. The list does not.
- The server stores only `http` and `https` addresses. It adds a missing `https://` and rejects everything else, for example free text or `javascript:`.
- The recipe form gets the field "Source" below the tags.
- The recipe page shows the domain as a link beside the tags. It opens the original in a new tab.
- Look, texts and states follow the approved mockups in `docs/design/issue-44-recipe-source-url/`.

Not included: import from the address, sources without an address (a cookbook page), several sources, the source in the overview or the search, a check that the page still exists.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `recipe-data-model`: recipes store the address of their source.
- `recipe-api`: create, replace and detail carry `source_url`; the address is checked and completed.
- `recipe-ui`: source in the form and on the recipe page.

## Impact

- Backend: one nullable column with an Alembic migration (existing recipes stay unchanged), one function that checks and completes the address, the recipe schemas and routes.
- Frontend: API types, `recipeForm.ts`, `display.ts`, `RecipeFormView.vue`, `RecipeDetailView.vue`, `style.css`.
- No new dependency, no change to the deployment, no ADR.
- Documentation: arc42 chapter 05.
