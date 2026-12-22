Every code task is test first: write the failing Vitest test, then the minimal code, then refactor. The approved look is `docs/design/issue-18-recipe-styling/` (open the HTML files and read `mockup.css`); copy sizes, colors and spacing from there. Update existing tests only where a task names the changed scenario; never delete a test that still describes valid behavior.

## 1. Architecture decision

- [ ] 1.1 Write `docs/adr/0011-primevue-ui-library.md` (Status Accepted, Context, Decision, Consequences) per design D1, D2, D6, in the style of ADR 0010. Add it to `docs/arc42/adoc/09_architecture_decisions.adoc`; update `04_solution_strategy.adoc` (UI library, light only), `05_building_block_view.adoc` (frontend: theme, display helpers) and `08_concepts.adoc` (design tokens, accessibility rules from the requirement "Layout follows the approved mockups") where they describe the frontend.

## 2. Theme and base styles

- [ ] 2.1 Install `primevue` (5.0.x), `@primeuix/themes` (3.x) and `@fontsource/inter` as dependencies. Write `src/theme.ts` (design D1) with a test that the preset's primary color is `#c2410c`. Install PrimeVue in `main.ts` with `darkModeSelector: false`; import Inter 400/600/700.
- [ ] 2.2 Rewrite `src/style.css` per design D4: tokens from `mockup.css`, Inter as font, no dark-mode block, no centered scaffold layout. Add the shared test helper `src/test/mountWithPrimeVue.ts` (design D7) and switch the existing view tests and `App.test.ts` to it; all existing tests stay green.

## 3. Display helpers

- [ ] 3.1 Scenario "Effort values": test and implement `effortWord` in `src/display.ts` (1 Easy, 2 Medium, 3 Elaborate, `null` → `–`) (design D5).
- [ ] 3.2 Test and implement `tileValue` in the same module: `null` → `–`, else the formatted value (e.g. `45 min`, `7/10`, `0/10`, `4`).

## 4. Overview

- [ ] 4.1 Scenarios "Overview shows recipes sorted by number", "Card of a recipe with only the required fields", "Effort values", "Rated recipe in the overview", "Rating of 0", "Unrated recipe" (overview part): update `RecipeListView.test.ts` to the tile display (`Time`/`Effort`/`Kids` labels, `–` for `null`, no `Kids' favorite:` label), then rebuild `RecipeListView.vue` as cards per `overview.html`: number badge, name, three tiles, PrimeVue `Tag` per tag, grid 1/2/3 columns at <640/640/1024 px, whole card a `RouterLink`, focus-visible outline. The test for "Recipe is opened from the overview" stays and passes.
- [ ] 4.2 Scenarios "Backend-unreachable hint on the overview" and "Try again after the backend is back": test that the hint shows a "Try again" button and that a click requests the list again and shows the card; implement with PrimeVue `Button`. Style the empty and unreachable hints per `states.html`; keep their texts (design D7).

## 5. Detail view

- [ ] 5.1 Test and implement the composable `useMinWidth(px)` in `src/useMinWidth.ts` with a stubbed `window.matchMedia` (initial value and update on `change`) (design D3).
- [ ] 5.2 Scenarios "Detail with all fields", "Detail with only the required fields", "Rated recipe in the detail view", "Rating of 0", "Unrated recipe" (detail part): update `RecipeDetailView.test.ts` to the four tiles (`Time`, `Effort`, `Serves`, `Kids`, `–` for `null`); rebuild the header area of `RecipeDetailView.vue` per `detail.html` (badge, name, tiles, tags, back link "All recipes").
- [ ] 5.3 Scenarios "Switching to the steps on a phone", "Side by side on a desktop" and "Line-wise ingredients and steps": with `matchMedia` stubbed to narrow, test the tabs `Ingredients (2)` / `Steps (3)`, ingredients visible first, steps visible after selecting the tab; stubbed to wide, test no tabs and both headings. Implement with PrimeVue `Tabs` and `useMinWidth(1024)`; one part only → no tabs. Lists keep bullets and numbers (step numbers as real text, per `detail.html`).
- [ ] 5.4 Scenarios "Unknown recipe" and "Backend-unreachable hint on the detail view": style both hints per `states.html`; keep texts and the back link; existing tests stay green.

## 6. Verification

- [ ] 6.1 Run `make check` twice in a row; both pass.
- [ ] 6.2 `trail grep "prefers-color-scheme"` finds nothing in `frontend/src/`; `npm --prefix frontend run build` shows no warning about a missing PrimeVue component.

Notes (human steps, not worker tasks): scenario "Manual acceptance against the mockups" is checked by the product owner with the dev servers before merge (needs backend on port 8000 and frontend on port 5173, and six recipes in the local database). The Raspberry Pi deploy is checked at the deploy gate.
