# 14. Sage green color palette

Date: 2026-12-23

## Status

Accepted

## Context

The app is orange: ADR-11 set the PrimeVue preset to orange-700 `#c2410c` and `src/style.css` carries the matching tokens. The product owner wants a calmer sage green look that fits a recipe book better (issue #32); the mockups are approved and passed a UX review (`docs/design/issue-32-sage-colors/`). A browser check of the running app showed that the preset color never reached the components: Aura defines `semantic.colorScheme.light.primary` from `{primary.500}`, and it wins over `semantic.primary.color`, so the app rendered `--p-primary-color: #f97316` instead of `#c2410c`.

## Decision

- **Dark sage as the primary color.** Primary is sage-600 `#4f6b4a`, hover and active are sage-700 `#3d5439`; white text on them has 5.9:1 and 8.3:1. Rejected: classic sage `#9caf88`, on which white text has only 2.4:1. PrimeVue 4 and the Aura preset stay (ADR-11 keeps its library choice; this ADR replaces only its color choice).
- **Set the primary colors in the light color scheme of the preset.** `theme.ts` sets `color`, `contrastColor`, `hoverColor` and `activeColor` in `semantic.colorScheme.light.primary` and drops them from `semantic.primary`, which keeps only the steps 50–950 of the sage scale. Rejected: moving the scale so that step 500 is the primary; the steps would no longer match the mockup.
- **Tokens stay in two places, a test keeps them equal.** `theme.test.ts` reads the tokens of `style.css` and compares them with the preset. Rejected: CSS tokens that point to `--p-primary-*`; it would probably work, but it ties the own styles to PrimeVue, and only five values are duplicated.
- Field borders darken from `#94a3b8` (2.6:1 on white) to `#7d8b78` (3.6:1); the hard-coded orange on card hover becomes the token `--primary-border-hover`. Red stays for errors and delete actions.

## Consequences

- Every page turns sage: header, buttons, tags, badges, sliders, focus outlines; the page background and lines turn slightly green.
- The browser tab icon becomes the approved sage favicon instead of the purple Vite icon.
- The UX review fixes are part of the change: a visible highlight for the suggestion chosen with the arrow keys, a visible hover on secondary and text buttons, and a disabled stepper button that looks inactive.
- No dark mode; a later dark mode would revisit `semantic.colorScheme.dark` the same way.
