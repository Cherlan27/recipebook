# UX review of mockups for issue #38: Christmas greeting

Reviewed 2026-12-23 against issue #38. Screenshots rendered at 390, 768 and
1280 px with `npm --prefix frontend run screenshot -- docs/design/issue-38-christmas-greeting`;
layout, target size and focus also measured at 320 x 568, 320 x 256 and 568 x 320.
The Inter web font loaded. The mockup and this review have the same author, so a
second look by a person is worth more than usual.

## Findings

#### U1 · MAJOR · At the stove, only a small part of the screen closes the greeting
- Source: Cook at the stove returns to the recipe; the phone browser has dropped the tab in the background and loads it again
- Evidence: `greeting-390.png`, button "Continue" (180 x 48 px on a full screen)
- Problem: The greeting comes at every load, so it can cover the recipe several times while cooking. Each time, a person with wet or busy hands must hit one button.
- Suggestion: A tap or click anywhere on the screen closes the greeting. "Continue" stays as the visible way and for the keyboard.
- Decision: adopt
- Outcome: done – a click anywhere and Esc close the greeting in the mockup; the README records it.

#### U2 · MINOR · The greeting could appear in the middle of using the app
- Source: Editor fills in the recipe form; Nielsen 3 (user control)
- Evidence: README, "When"; no screenshot, the rule is missing
- Problem: Three cases are not defined: the app stays open past midnight, the server was unreachable at the start and the user becomes known later, and a second login without loading the page again. A full-screen dialog could then interrupt the user's work.
- Suggestion: Add the rule to the README: the app decides once per page load, when the first page after the start or after the login opens. It never appears later in the same page load.
- Decision: adopt
- Outcome: done – the README has the rule "Decided once per page load".

#### U3 · MINOR · The red hat has little contrast to the green background
- Source: Kids and family, a person with red-green color blindness; measured contrast
- Evidence: `greeting-390.png`, hat; `#d0312d` on `#3d5439` has 1.6:1
- Problem: Red and green are similarly dark here. With red-green color blindness the hat nearly disappears, and the white brim seems to float. The picture is decorative, so this breaks no WCAG rule, but the README says that the hat stands out.
- Suggestion: Give the hat a thin white outline, like a sticker, and correct the README.
- Decision: adopt
- Outcome: done – the hat has a white outline, and the README names the low contrast.

## Checked, no finding

- **Contrast:** text and button 8.3:1, button on hover 7.0:1.
- **Targets and keyboard:** the button is 180 x 48 px, has the focus at the start and a visible focus ring.
- **Widths:** no horizontal scrolling from 320 px. At 320 x 256 (zoom) the content scrolls and "Continue" is reachable.
- **Motion:** ends after 4.4 seconds and is off with "reduce motion".
- **Screen reader:** the dialog is named by the heading, the picture is hidden.
- **States:** the greeting loads no data, so there is no empty, loading or error state.
