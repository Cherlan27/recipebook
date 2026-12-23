---
title: "Set PrimeVue's primary color in the light color scheme of the preset, otherwise the theme overrides it"
author: Lukas
date: 2026-12-23
branch: issue-32-sage-colors
id: l-9ca011c7
scope: repo
status: active
replaces: l-1d4d4940
src: agent
touches:
  - openspec/changes/sage-colors/proposal.md
  - frontend/src/theme.ts
  - frontend/src/style.css
---

## Decided
- Since issue #32, set the primary, hover and contrast colors in the light color scheme of the preset, not next to the palette steps.

## Tried and ruled out
- Trusting the unit test of the preset: it was green while the browser rendered another orange. It reads the object, not the result.
- Moving the palette so that step 500 is the primary color: the steps would no longer match the approved mockup.

## Watch out
- Aura's light color scheme has its own primary color, which points to step 500 and wins. Check the computed value in the browser.
- In the tag suggestions, the row reached with the arrow keys is marked by a focus class. Its selected attribute stays false, so a style on the selected state does not show it.

In the code: `frontend/src/theme.ts` set `semantic.primary.color` to `#c2410c` before #32, but `--p-primary-color` was `#f97316` (measured 2026-12-23). Aura defines `semantic.colorScheme.light.primary.color` as `{primary.500}`. The row is `.p-autocomplete-option.p-focus` with `aria-selected="false"`; the rule is in `frontend/src/style.css`.
