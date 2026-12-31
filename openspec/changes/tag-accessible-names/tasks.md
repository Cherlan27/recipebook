Work test first: write the browser check, see it fail for the expected reason, then change the code. The checks need Chromium for Playwright. `node scripts/checkUi.mjs tags` (in `frontend/`) runs only the new file; it uses `dist/`, so run `npm run build` after each change of the source.

Two attributes change in `src/`. Do not change anything else there, and do not change existing tests or checks. `optionLabel` was tried in the browser before this proposal and gives all the names below.

## 1. Accessible names of tags

- [x] 1.1 New `frontend/ui-checks/tags.check.mjs`, form: scenario "Names of suggestions and chosen tags in the form". Read the accessible names with `getByRole('option', { name, exact: true })` or `ariaSnapshot()`, not with the inner text. The check fails with "[object Object]"; then replace `field="label"` with `optionLabel="label"` in `RecipeFormView.vue`, and it passes.
- [x] 1.2 Same file, filter panel: scenario "Names of suggestions and chosen tags in the panel". It fails; then make the same replacement in `FilterPanel.vue`, and it passes.
- [ ] 1.3 Same file: scenario "Tags picked and removed by pointer and keyboard" in the form, one check with the mouse and one with the keyboard only (arrow keys, Enter, Backspace). These two also pass without the fix; they guard the behavior.
- [ ] 1.4 Same file: "[object Object]" does not occur in the HTML of the overview, the open filter panel with suggestions and a chosen tag, the recipe page, the form with suggestions and chosen tags, and the calendar.

## 2. Verification

- [ ] 2.1 Run `make -j4 check`; it passes twice in a row.
- [ ] 2.2 Run `make check-ui`; it passes.
