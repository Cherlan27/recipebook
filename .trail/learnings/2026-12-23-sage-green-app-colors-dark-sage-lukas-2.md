---
title: "Sage green app colors: dark sage for the header and buttons, a soft sage for highlights and hover"
author: Lukas
date: 2026-12-23
branch: issue-32-sage-colors
id: l-f1b0a939
scope: repo
status: active
replaces: l-155999ec
src: agent
touches:
  - frontend/src/theme.ts
  - frontend/src/style.css
---

## Decided
- The product owner chose the dark sage header on a light sage background (issue #32, 2026-12-23). No reason was given.
- Buttons, links and sliders use a dark sage. Red stays for errors and delete.

## Tried and ruled out
- Classic sage as the button color: white text on it has only 2.4:1.
- Keeping the warm cream background with sage accents: shown as a mockup, not chosen.
- A light sage header with dark text: shown as a mockup and recommended by Claude, not chosen.
- A slightly darker tint: gray hint text on it fell to 4.4:1, below the required 4.5:1.

## Watch out
- The lightest tint is nearly white (1.05:1), so it cannot show a highlighted row or a hover on its own. The product owner adopted the soft tone for the highlighted tag suggestion and the button hover.
- The old field border had 2.6:1 on white, although its code comment claims 3:1.

In the code: the colors live in `frontend/src/theme.ts` (PrimeVue preset) and `frontend/src/style.css` (tokens). Primary `#4f6b4a`, hover `#3d5439`, tint `#f8faf7` (rejected `#f4f7f2`), soft `#e6ede2`, field border `#7d8b78` (was `#94a3b8`), classic sage `#9caf88`. Mockups and review: `docs/design/issue-32-sage-colors/`.
