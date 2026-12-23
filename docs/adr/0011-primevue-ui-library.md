# 11. PrimeVue as the UI component library

Date: 2026-12-22

## Status

Accepted

ADR-14 (2026-12-23) replaces the color choice below with the sage green palette; PrimeVue 4 and the Aura preset stay.

## Context

Issue #18 styles the overview and detail view after approved mockups. The scaffold has no UI library: no theme, no components, and a `style.css` with a dark-mode block. Follow-up issues need the same building blocks: #9 (recipe CRUD forms) needs inputs, selects and a confirm dialog, #10 (search) needs a filter bar. The mockups use Inter and an orange primary (`#c2410c`, orange-700).

## Decision

Use PrimeVue 4 (pinned to `^4.5.5`, with `@primeuix/themes` `^2.0.3`) in styled mode with the Aura preset, customized by `definePreset` in `src/theme.ts`: the primary palette becomes orange-700 `#c2410c` (hover `#9a3412`). `main.ts` installs PrimeVue with `darkModeSelector: false`, so the interface is light-only regardless of the system setting. Components are used where they add behavior or accessibility — `Tabs`, `Tag`, `Button` — imported per use; cards and stat tiles are own markup. The font is self-hosted Inter (`@fontsource/inter`, weights 400, 600, 700). Shared design tokens are CSS custom properties in `src/style.css`, taken from the mockup `mockup.css`.

PrimeVue 5 and `@primeuix/themes` 3 ship under the commercial PrimeUI License and need a license key (without one, every page shows an "Invalid PrimeUI License" banner); the project therefore pins the MIT-licensed 4.x line.

## Consequences

- `primevue`, `@primeuix/themes` and `@fontsource/inter` are production dependencies; the Docker image and the Pi deploy grow accordingly.
- Unstyled mode with own CSS was rejected because it rebuilds what Aura gives; Tailwind was rejected because it offers no components for #9/#10.
- PrimeVue `Card` was rejected because it adds no link semantics; the whole card is a `RouterLink` in own markup.
- The scaffold's dark-mode block is removed; a later dark mode would revisit the preset and tokens.
- The 4.x line is pinned: PrimeVue 5 and `@primeuix/themes` 3 switched to the commercial PrimeUI License with a license key. When 4.x is no longer maintained, the exit path is own components or another MIT-licensed library.
- Google Fonts was rejected because it sends an external request and breaks offline use on the Pi; the system font was rejected because it deviates from the approved look.