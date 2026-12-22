## Context

The approved look is in `docs/design/issue-18-recipe-styling/` (`overview.html`, `detail.html`, `states.html`, `mockup.css`, README with all decisions, `ux-review.md`). The frontend has no UI library, a scaffold `style.css` with dark mode, and Vitest tests in jsdom that assert visible texts. PrimeVue 5.0.x and `@primeuix/themes` 3.x are current.

## Goals / Non-Goals

**Goals:** match the mockups; a theme and tokens that #9 and #10 reuse; keep all existing behavior tests meaningful.

**Non-Goals:** dark mode, search or filters (#10), editing (#9), images (#4), visual regression tests.

## Decisions

**D1 – PrimeVue styled mode with an Aura preset.** `src/theme.ts` exports `definePreset(Aura, …)` with an orange primary palette (`primary.700` = `#c2410c` used as `primary.color`, hover `#9a3412`); `main.ts` installs PrimeVue with `theme: { preset, options: { darkModeSelector: false } }`, so the system dark mode never applies. Rejected: unstyled mode with own CSS (rebuilds what Aura gives), Tailwind (no components for #9/#10).

**D2 – Use PrimeVue only where it adds behavior or accessibility: `Tabs`, `Tag`, `Button`.** Cards and tiles are own markup (`<RouterLink>` around the card, tiles as `<dl>`-style label/value pairs) styled with the tokens. Rejected: PrimeVue `Card` (no link semantics; a link around its markup adds nothing).

**D3 – Width switch in script, not by hiding in CSS.** A small composable `useMinWidth(1024)` (based on `window.matchMedia`, updates on `change`) decides between `Tabs` and the side-by-side layout with `v-if`. Card columns use plain CSS media queries. Tests stub `matchMedia`. Rejected: rendering both layouts and hiding one with CSS (duplicate text for screen readers and tests).

**D4 – Tokens in two places.** Primary palette in the preset (D1); app tokens as CSS custom properties in `src/style.css`, taken from `mockup.css` (`--ground`, `--surface`, `--line`, `--heading`, `--text`, `--muted`, `--muted-on-ground` `#475569`, radii). The scaffold's dark-mode block and centered layout are removed.

**D5 – Display rules as pure functions.** `src/display.ts`: `effortWord(effort)` and `tileValue(value, format)` (returns `–` for `null`). Unit-tested; the views only call them. Rejected: logic in templates (untestable in isolation, duplicated in two views).

**D6 – Self-hosted Inter via `@fontsource/inter` (400, 600, 700).** Works offline on the Pi and sends no request to Google. Rejected: Google Fonts link (external request), system font (deviates from the approved look).

**D7 – Hint texts stay.** "No recipes yet", "The backend is not reachable" and "Recipe not found" keep their wording, so the existing hint tests stay unchanged; the mockup copy is illustrative. New: the "Try again" button. View tests install PrimeVue through one shared helper `src/test/mountWithPrimeVue.ts`.

## Risks / Trade-offs

- [PrimeVue 5 API differs from older examples on the web] → the worker uses the installed package's types and the v5 docs; `vue-tsc` catches wrong props.
- [jsdom has no `matchMedia`] → the composable is tested with a stub; the real switch is checked in the manual acceptance.
- [Bundle size grows] → components are imported per use (no global registration); acceptable for a home-network app.
- [Docker image and Pi deploy change] → checked by hand at the deploy gate.
