# UX review of mockups for issue #32: sage green color scheme

Reviewed 2026-12-23 against issue #32 (no orange left, text contrast at least
4.5:1, focus and controls at least 3:1, red still recognizable without telling
red from green, layout unchanged). Screenshots rendered at 390, 768 and 1280 px
with `npm --prefix frontend run screenshot -- docs/design/issue-32-sage-colors`.
The Inter web font loaded. Extra views: simulated deuteranopia for the delete
dialog and the form errors, hover on a card and on "Edit", keyboard focus on
"Log out".

**Passed:** text contrast at rest is at least 4.5:1 on every page and width
(inactive buttons are exempt). Focus outline 5.6:1 or more, field border 3.6:1.
With deuteranopia the red turns olive, but every error and delete action also
has text or an icon. The review covers colors; layout and texts were approved
in #10, #25 and #5.

## Findings

#### U1 · MAJOR · Highlighted tag suggestion is almost invisible
- Source: Editor persona, adds a tag with the arrow keys and Enter; Nielsen 1 (visibility of system status)
- Evidence: `edit-390.png`, suggestion list, row "family"
- Problem: The highlighted row (`#f8faf7`) has 1.05:1 against white. The orange tint of today is just as light (1.06:1), but its warm hue helped. The editor cannot see which tag Enter will add.
- Suggestion: Use `--primary-soft` (`#e6ede2`) for the highlighted row and `--muted-dark` for the count on it (6.3:1; the current gray would have only 4.0:1).
- Decision: adopt
- Outcome: done – sage.css gives the highlighted row `--primary-soft` and its count `--muted-dark`; the screenshot shows both.

#### U2 · MINOR · Hover on "Edit", "Cancel" and "Clear all" gives almost no feedback
- Source: Planner persona on the desktop; Nielsen 1 (visibility of system status)
- Evidence: hover on "Edit" in `detail.html` at 768 px; `.btn-secondary:hover` and `.btn-text:hover` in `form.css`
- Problem: These buttons change from white to `--primary-tint`, a contrast of 1.05:1. Filled buttons and cards react visibly, these do not.
- Suggestion: Use `--primary-soft` as the hover background of both button types (text on it 7.0:1).
- Decision: adopt
- Outcome: done – sage.css gives `.btn-secondary:hover` and `.btn-text:hover` the `--primary-soft` background.

#### U3 · MINOR · Disabled stepper button looks active
- Source: Editor persona, sets kids' favorite to 10 and taps "+" again
- Evidence: `edit-390.png`, "Kids' favorite", button "+"
- Problem: The disabled "+" differs from the active "−" only by the almost white tint and a gray sign; the border is the same.
- Suggestion: Give the disabled button the light border `--line` instead of `--field-border`.
- Decision: adopt
- Outcome: done – sage.css sets `border-color: var(--line)` on the disabled stepper button; the screenshot shows it.

#### U4 · IDEA · Browser tab still shows the purple Vite icon
- Source: Consistency with the design tokens; open decision in the README
- Evidence: `palette-390.png`, "Icon in the browser tab"
- Problem: The purple flash of the scaffold does not fit the sage colors and does not say "recipes".
- Suggestion: Replace `frontend/public/favicon.svg` with the `favicon.svg` of this folder.
- Decision: adopt
- Outcome: done – the README records the decision; the implementation replaces `frontend/public/favicon.svg` with this folder's `favicon.svg`.
