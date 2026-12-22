# UX review of mockups for issue #18

Reviewed: `overview.html`, `detail.html`, `mockup.css` and their renders at
390, 768 and 1280 px (`.ux-review/issue-18-recipe-styling/`, 2026-12-22).
Context: issue #18 acceptance criteria, mockup README, personas from the
ux-review skill.

Overall: the card layout, tokens and type sizes match the README decisions.
Inter loads, contrast of the primary color holds (white on `#c2410c` = 5.18:1),
touch targets are ≥ 44 px, and "Elaborate" fits its stat tile at 390 px.
The findings below are what the renders and the checks did not cover.

#### U1 · MAJOR · Required states are not mocked up
- Source: issue #18 acceptance criteria ("Die bestehenden Zustände bleiben erhalten … und sind im neuen Layout gestaltet"); systematic check "States"
- Evidence: `overview.html`, `detail.html` — only the happy path exists
- Problem: no empty overview (no recipes), no error state (backend unreachable), no "recipe not found" and no loading design. The implementer has no visual reference for states the acceptance criteria require, and #9 and #10 will reuse the same base styles.
- Suggestion: add mockups for the overview empty state, the overview/detail error state and the detail not-found state (e.g. `states.html` or an extra section per page) using the existing tokens.
- Decision: adopt
- Outcome: done – states.html mocks the overview empty state, the backend error state and the detail not-found state; README documents them.

#### U2 · MAJOR · Muted text on the page background fails WCAG AA contrast
- Source: WCAG 1.4.3 contrast (measured on the rendered page)
- Evidence: `overview-390.png`, stat tiles and page title; `mockup.css` `.stat .label` and `.page-title .count`
- Problem: `--muted` `#64748b` on `--ground` `#faf7f2` is 4.45:1, below the 4.5:1 needed for this small text (11 px uppercase labels, 14 px count). The stat labels are exactly what the cook at the stove must read at a distance.
- Suggestion: use slate-600 `#475569` for text on `--ground` (7.09:1 measured); keep `--muted` only on `--surface` (4.76:1, unselected tabs pass).
- Decision: adopt
- Outcome: done – stat labels and the recipe count now use slate-600 #475569 on the page background (7.09:1, measured).

#### U3 · MINOR · Tabs have no keyboard support beyond click
- Source: WCAG 2.1.1 keyboard; WAI-ARIA tabs pattern (arrow keys, roving tabindex)
- Evidence: `detail.html` inline script; verified in the browser: only a `click` handler exists, no `keydown` handling
- Problem: keyboard users cannot move between the two tabs with arrow keys as the tabs pattern expects; unselected tabs stay in the tab order. PrimeVue Tabs will cover this in the implementation, but the mockup is the reference and models the wrong behavior.
- Suggestion: add ArrowLeft/ArrowRight handling and roving `tabindex` to the mockup script, or note in the README that keyboard behavior comes from PrimeVue Tabs.
- Decision: adopt
- Outcome: done – the tab script implements ArrowLeft/ArrowRight with roving tabindex and focus, per the WAI-ARIA tabs pattern.

#### U4 · MINOR · Panel headings disappear from assistive technology on phone and tablet
- Source: Nielsen heuristic 4 / accessibility (document structure, screen readers)
- Evidence: `mockup.css` `.panel h2 { display: none }` below 1024 px
- Problem: on phone and tablet the only "Ingredients"/"Steps" heading is `display: none`, so screen-reader users lose the heading; they only hear the tab label.
- Suggestion: use a visually-hidden style (clip, 1 px) instead of `display: none` so the heading stays in the accessibility tree.
- Decision: adopt
- Outcome: done – panel headings are visually hidden on phone and tablet instead of display:none, so screen readers keep them.

#### U5 · MINOR · Detail view never shows a missing value
- Source: issue #18 acceptance criteria ("Fehlende Werte zeigen `–`"); persona "Cook at the stove"
- Evidence: `detail.html` — all four stat tiles hold a value; only `overview.html` (card 6) shows `–`
- Problem: the overview proves a recipe can lack a kids' rating, but the detail mockup gives no reference for how `–` looks in the larger hero tiles; the implementer has to guess.
- Suggestion: set one detail tile (e.g. Serves or Kids) to `–` in the mockup, or state in the README that the overview rule applies unchanged to the hero tiles.
- Decision: adopt
- Outcome: done – the detail hero shows a missing Serves value as `–`; the README states the rule applies to the hero tiles.

#### U6 · IDEA · Steps are numbered with CSS counters that screen readers may skip
- Source: accessibility (screen reader labels)
- Evidence: `mockup.css` `.steps { list-style: none }` with `li::before { content: counter(step) }`
- Problem: step numbers rendered as CSS content are not reliably announced, so a screen-reader user hears the steps without their order numbers.
- Suggestion: keep the native `<ol>` markers visible (or add `aria-label="Step N"` / visible numbering in the text) so the number is part of the accessible name.
- Decision: adopt
- Outcome: done – step numbers are real text in a span.badge, announced by screen readers, with the same look.

#### U7 · IDEA · Cards have no explicit focus style
- Source: WCAG 2.4.7 focus visible; persona "Planner" navigating with the keyboard
- Evidence: `overview.html` cards; `mockup.css` styles `.card:hover` only
- Problem: keyboard focus on a card relies on the browser default outline, which is easy to miss on the light background and inconsistent across browsers.
- Suggestion: add a `.card:focus-visible` rule with a 2 px `--primary` outline and a small offset, mirroring the hover shadow.
- Decision: adopt
- Outcome: done – cards get a 2px primary focus-visible outline; verified on the first Tab stop.

## Outcome

All 7 findings adopted and applied on 2026-12-22; re-rendered and verified
programmatically (contrast, keyboard, focus outline, states page).