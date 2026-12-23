## Context

Colors live in two places: the PrimeVue preset (`src/theme.ts`) and the CSS tokens (`src/style.css`). The approved values are in `docs/design/issue-32-sage-colors/sage.css`.

## Decisions

### D1: Dark sage as the primary color
Primary is sage-600 `#4f6b4a`, hover and active sage-700 `#3d5439`. White text on them has 5.9:1 and 8.3:1. Rejected: classic sage `#9caf88`, white text on it has only 2.4:1. Recorded in ADR 0014, which replaces the color choice of ADR 0011; PrimeVue 4 and Aura stay.

### D2: Set the primary colors in the light color scheme of the preset
Aura defines `semantic.colorScheme.light.primary` (`color: {primary.500}`, `hoverColor: {primary.600}`, `activeColor: {primary.700}`). It wins over `semantic.primary.color`, so the current preset value has no effect in the browser. The preset sets `color`, `contrastColor`, `hoverColor` and `activeColor` in `semantic.colorScheme.light.primary` and drops them from `semantic.primary`, which keeps only the steps 50–950. Rejected: moving the scale so that step 500 is the primary; the steps would no longer match the mockup.

### D3: Two places stay, a test keeps them equal
`theme.test.ts` reads `style.css` and compares its tokens with the preset. Rejected: CSS tokens that point to `--p-primary-*`. It would probably work, but it ties the own styles to PrimeVue, and only five values are duplicated.

### D4: Highlight the focused suggestion, not only the selected one
PrimeVue marks the suggestion under the arrow keys with `p-focus`; `aria-selected` stays `false`. The mockup uses `aria-selected`, so the app rule also covers `.p-focus`.
