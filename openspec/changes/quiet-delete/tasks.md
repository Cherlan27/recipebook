Work test first: write the test or check, see it fail for the expected reason, then change the code. The mockups and the README in `docs/design/issue-54-quiet-delete/` show the look and the behavior; `delete.css` has the styles to take over. The browser checks need Chromium for Playwright. `node scripts/checkUi.mjs recipe-menu` (in `frontend/`) runs only the new file; it uses `dist/`, so run `npm run build` after each change of the source.

The issue removes the button "Delete", so existing tests and checks must reach the confirmation through the menu. Change only how they get there or what they wait for. Do not change what they expect. The places are named in 1.3 and 2.1; if another test fails, stop and report it.

## 1. Menu and confirmation

- [x] 1.1 New `frontend/src/components/RecipeMenu.vue` with `RecipeMenu.test.ts` (mounted with `attachTo: document.body`): scenarios "Open the menu", "Close the menu by keyboard" and "Close the menu by mouse or touch" (design D1, D3). Arrow keys, Home and End keep the focus on the entry and do not scroll the page. The entry has `tabindex="-1"`. One test shows that no listener stays on the document after the menu closes and after the component is unmounted while the menu is open.
- [x] 1.2 `RecipeMenu.test.ts`: a press on the entry focuses "⋯", closes the menu and then emits `delete` once, in this order (design D2).
- [x] 1.3 `RecipeDetailView.vue` uses `RecipeMenu` instead of the button "Delete": scenarios "Delete confirmed", "Delete cancelled", "Recipe is still planned" and "Recipe is not planned any more". The seven tests that press "Delete" (six in `RecipeDetailView.test.ts`, one in `sessionExpired.test.ts`) open the menu and press the entry through one helper in `src/test/`. One new test: the page has no button "Delete".
- [x] 1.4 `style.css`: "Edit" and "⋯" beside each other at every width, the menu as in `delete.css`, the focus outline as for `.icon-btn`. Remove the styles that nothing uses any more: the two-column grid of `.detail-actions`, `.btn-danger-outline`, and the rule for `max-width: 359px` if "Calendar" still does not wrap at 320 px without it.

## 2. Browser checks

- [x] 2.1 The checks that press, focus or wait for "Delete" in `calendar`, `colors`, `filter`, `form`, `source` and `tags` use the menu: one helper in `ui-checks/helpers.mjs` opens the confirmation, checks that only wait for the page wait for "More actions", and the check in `source.check.mjs` that starts at "Delete" starts at "More actions". The check "no orange is left" in `colors.check.mjs` also scans the page with the open menu.
- [x] 2.2 New `ui-checks/recipe-menu.check.mjs`: scenarios "Open the menu", "Close the menu by keyboard" and "Close the menu by mouse or touch", with mouse, touch and keyboard.
- [x] 2.3 Same file: scenario "Focus after the confirmation", nine cases. For the failed delete the route answers 500. Wait for the state (the dialog is gone), not for a fixed time.
- [x] 2.4 Same file: scenarios "Layout of the recipe menu" and "Menu entry is readable".
- [x] 2.5 Take a screenshot of the recipe page, the open menu and the confirmation at 390 and 1280 px, with a recipe that has a photo, tags, a source and planned days. Compare each with `detail.html`, `detail-menu.html` and `delete.html` (size, position, corners, buttons, texts), and correct the app where it differs.

## 3. Documentation

- [x] 3.1 `docs/arc42/adoc/05_building_block_view.adoc`: the row of `RecipeDetailView.vue` says that "Delete recipe" is in the menu "⋯"; a row for `RecipeMenu.vue`.

## 4. Verification

- [x] 4.1 Run `make -j4 check`; it passes twice in a row.
- [x] 4.2 Run `make check-ui`; it passes.
- [x] 4.3 Run `node scripts/checkUi.mjs recipe-menu` 20 times, four at a time; every run passes.
