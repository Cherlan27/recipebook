## Why

The app is orange (`#c2410c`, #18). The product owner wants a calmer sage green look that fits a recipe book better. The mockups are approved and passed a UX review (`docs/design/issue-32-sage-colors/`). Closes #32.

## What Changes

- The orange palette becomes a sage palette in the PrimeVue preset (50–950) and in the CSS tokens. Page background and lines turn slightly green. Red stays for errors and delete.
- The preset color really reaches the PrimeVue components. Today Aura's light color scheme overrides it: the app renders `--p-primary-color: #f97316`, not `#c2410c`.
- The hard-coded orange on card hover becomes a token.
- Field borders get darker: 3.6:1 on white instead of 2.6:1.
- From the UX review: a visible highlight for the tag suggestion chosen with the arrow keys, a visible hover on secondary and text buttons, a disabled stepper button that looks inactive.
- The browser tab icon becomes a white book on sage instead of the purple Vite icon.
- From the review: field errors show the icon of the mockup, and toasts take the dark colors of the mockup (the success toast had 3.15:1).
- No other change to layout, font, sizes or texts. No dark mode.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `recipe-ui`: new requirement for the sage colors; the mockup requirement takes its colors from `docs/design/issue-32-sage-colors/`.
- `login-ui`: the login mockup requirement takes its colors from the same folder.

## Impact

- `frontend/src/theme.ts`, `frontend/src/theme.test.ts`, `frontend/src/style.css`, `frontend/public/favicon.svg`.
- New `frontend/ui-checks/colors.check.mjs`.
- New ADR 0014 (replaces only the color choice of ADR 0011); arc42 chapters 04, 08, 09.
- No backend, API, database or dependency change.
