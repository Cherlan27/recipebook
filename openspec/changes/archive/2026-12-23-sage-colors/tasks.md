Colors only: no change to layout, sizes, fonts or texts. The approved values are in `docs/design/issue-32-sage-colors/sage.css`; the reasons are in its `README.md`. Do not change files under `docs/design/`. Expected values change only where a task names them.

## 1. Architecture decision

- [x] 1.1 Write `docs/adr/0014-sage-color-palette.md` (Status Accepted, Context, Decision, Consequences) per design D1–D3, in the style of ADR 0013. In `docs/adr/0011-primevue-ui-library.md` add under Status that ADR 0014 replaces the color choice; change nothing else there. Add ADR-14 to `docs/arc42/adoc/09_architecture_decisions.adoc` and name it in the ADR-11 entry; update the color statements in `04_solution_strategy.adoc` and `08_concepts.adoc` ("Tokens in two places": a test keeps both equal).

## 2. Palette

- [x] 2.1 Scenario "Preset and style tokens agree": change `theme.test.ts` from `#c2410c` to the sage values (this change is intended): steps 50–950, `semantic.colorScheme.light.primary` with color `#4f6b4a`, contrast `#ffffff`, hover and active `#3d5439`, and equality with `--primary`, `--primary-hover`, `--primary-soft` (100), `--primary-tint` (50), `--primary-border` (200) and `--primary-border-hover` (300) read from `style.css`. See it fail, then change `theme.ts` (design D2) and the tokens in `style.css`, including `--ground`, `--line` and `--field-border`. Tokens in `style.css` hold hex values, not `var()`.
- [x] 2.2 Replace the hard-coded `#fdba74` in `.card:hover` with `--primary-border-hover`. Update every comment in `style.css` and `theme.ts` that names orange or a contrast value of an old color; calculate the new values.

## 3. States from the UX review and tab icon

- [x] 3.1 Create `frontend/ui-checks/colors.check.mjs` in the style of `form.check.mjs`, with checks for the scenarios "PrimeVue renders the sage primary color", "No orange is left", "Text and controls are readable" and "Errors do not depend on color alone". For "No orange is left" compare computed colors with the eleven old preset values, `#faf7f2` and `#ede5da`; wait until the hover transition or dialog animation has ended. To prove that the check can fail, run it once against the old `theme.ts` and `style.css` (`git stash` or a temporary edit) and report the result.
- [x] 3.2 Scenario "The suggestion chosen with the arrow keys is visible": add the check, see it fail, then style `.p-autocomplete-option.p-focus` and the existing selected rule with `--primary-soft`, and the `.uses` count inside with `--muted-on-ground` (design D4).
- [x] 3.3 Scenario "Hover is visible on secondary and text buttons": add the check, see it fail, then use `--primary-soft` in `.btn-secondary:hover` and `.btn-text:hover`.
- [x] 3.4 Scenario "A disabled stepper button looks inactive": add the check, see it fail, then set the border of `.stepper button[disabled]` to `--line`.
- [x] 3.5 Scenario "The browser tab shows the sage icon": add a check that the served `/favicon.svg` equals `docs/design/issue-32-sage-colors/favicon.svg` (ignore line endings), see it fail, then copy the file to `frontend/public/favicon.svg`.

## 4. Verification

- [x] 4.1 `grep -rniE "\borange|c2410c|9a3412|ffedd5|fff7ed|fed7aa|fdba74|f97316" frontend/src` finds nothing.
- [x] 4.2 `make check-ui` passes (needs Chromium from Playwright; it uses its own ports). It includes the checks of groups 2 and 3.
- [x] 4.3 `make check` passes twice in a row.

Notes (human step, not a worker task): the manual acceptance scenarios against the mockups are checked by the product owner before the merge.
