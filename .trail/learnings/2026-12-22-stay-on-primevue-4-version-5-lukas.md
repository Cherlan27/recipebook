---
title: "Stay on PrimeVue 4: version 5 needs a paid-style license key"
author: Lukas
date: 2026-12-22
branch: issue-18-recipe-styling
id: l-6229a465
scope: repo
status: active
src: agent
touches:
  - frontend/package.json
  - frontend/src/theme.ts
  - docs/adr/0011-primevue-ui-library.md
---

## Decided
The frontend pins PrimeVue to the 4.x line and @primeuix/themes to 2.x, both MIT. PrimeVue 5 and @primeuix/themes 3 moved to the commercial "PrimeUI License": without a license key every page shows a red "Invalid PrimeUI License" banner. A free Community License exists, but it needs yearly renewal, ships the key in the frontend and comes only as a compiled package.

## Tried and ruled out
- PrimeVue 5.0.6 with @primeuix/themes 3.1.1: banner in the running app; tests and build were green, so only a manual look caught it.
- Community License key: rejected for the renewal duty and license risk in a private home project.

## Watch out
- Do not accept a dependency bot or `npm install primevue@latest` that moves to 5.x or themes 3.x.
- When 4.x is no longer maintained, the exit path in ADR 0011 is own components or another MIT library.
- With themes 2.x, `definePreset` loses the semantic token types; theme.ts casts the preset for reads.

In the code: frontend/package.json (`primevue` ^4.5.5, `@primeuix/themes` ^2.0.3), frontend/src/theme.ts, docs/adr/0011-primevue-ui-library.md. Check a version's license with `npm view primevue@<v> license`.
