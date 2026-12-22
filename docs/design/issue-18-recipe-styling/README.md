# Mockups for issue #18: styling of overview and detail view

Approved design for #18 (variant B, "cards"). Static HTML, no build step:
open `overview.html` in a browser and click a card to reach `detail.html`.
Resize the window to see the phone, tablet and desktop layouts.

These files are a reference for the implementation, not app code. The
implementation uses PrimeVue components; the mockup only shows the target look.

## Decisions from refinement

- **UI framework:** PrimeVue with the Aura preset. It needs an ADR before it is
  implemented (new dependency).
- **Look:** plain and warm. Primary color orange-700 `#c2410c` instead of the
  Aura default (emerald), so white text on primary meets 4.5:1. Font Inter.
- **Light mode only.** The scaffold's light/dark switch is removed.
- **Overview:** one card per recipe with number badge, name, three stat tiles
  (time, effort, kids' favorite) and tags. 1 column on phone, 2 from 640 px,
  3 from 1024 px. Effort is shown as a word: 1 Easy, 2 Medium, 3 Elaborate.
  A missing value shows `–`.
- **Detail:** header area with badge, name, four stat tiles (time, effort,
  servings, kids' favorite) and tags. On phone and tablet, ingredients and steps
  are two tabs. From 1024 px both are shown side by side (ingredients 360 px left).
- **Kitchen readability:** ingredients and steps at 17–18 px, line height ≥ 1.45,
  touch targets ≥ 44 px.
- **Shared tokens:** the custom properties in `mockup.css` (colors, radii) become
  the shared base styles that #9 and #10 reuse. Muted text on the page
  background uses slate-600 `#475569` (WCAG AA); slate-500 stays for white
  surfaces.
- **States:** `states.html` shows the three required states: overview without
  recipes, overview with unreachable backend, and detail not found. Missing
  values (`–`) follow the overview rule in the hero tiles as well.

## Variant not chosen

Variant A ("clean list": white list with dividers, single-column detail) was
dropped in favor of the cards.
