## Why

The overview and detail view still use the scaffold styles: centered column, 56 px heading, no layout. They are hard to read while cooking, and #9 and #10 need a shared look and components to build on. The design is approved as mockups and passed a UX review (`docs/design/issue-18-recipe-styling/`). Closes #18.

## What Changes

- Add PrimeVue with the Aura preset and an orange primary color (`#c2410c`); self-hosted Inter font. Light mode only: the scaffold's dark mode is removed.
- Shared design tokens (colors, radii) in one place, for #9 and #10.
- Overview: one card per recipe (number badge, name, tiles for time, effort and kids' favorite, tags), 1/2/3 columns by width; the whole card links to the detail view.
- Detail view: header with badge, name, four tiles (time, effort, servings, kids' favorite) and tags; ingredients and steps as two tabs below 1024 px, side by side from 1024 px.
- Effort shown as a word (Easy, Medium, Elaborate). Missing tile values show `–` instead of being hidden. **BREAKING** for the current display rules: the kids' favorite label changes from `Kids' favorite: 7/10` to a tile `Kids` / `7/10`.
- Empty, backend-unreachable and not-found states styled as in `states.html`; the backend-unreachable state on the overview gets a "Try again" button.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `recipe-ui`: card overview, tile display with `–` for missing values, effort as a word, detail tabs, styled states with retry, responsive layout, light-only look.

## Impact

- `frontend/package.json`: dependencies `primevue`, `@primeuix/themes`, `@fontsource/inter`.
- `frontend/src/`: `main.ts`, `style.css`, `RecipeListView.vue`, `RecipeDetailView.vue`, their tests, new theme and display helpers.
- New ADR 0011 (PrimeVue); arc42 chapters 04, 05, 08, 09.
- Docker image grows by the new packages; the Raspberry Pi deploy is checked by hand. No backend or API change.
