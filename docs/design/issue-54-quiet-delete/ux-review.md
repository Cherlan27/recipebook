# UX review of mockups for issue #54: delete less prominent

Reviewed 2027-01-01 against issue #54 and the README. Screenshots rendered at 390, 768
and 1280 px with `npm --prefix frontend run screenshot -- docs/design/issue-54-quiet-delete`;
the open menu also checked at 320 and 360 px. The Inter web font loaded. No page overflows.
"Edit", "⋯" and the menu entry are at least 44 px high, "⋯" is 44 px wide and 8 px away
from "Edit". A second tap on "⋯" closes the menu, so a double tap does not reach "Delete
recipe", which starts 11 px below the button. The dialog names the recipe, so it does not matter that the open menu covers
the title at 768 px for a moment. In `delete-*.png` the dark background ends at 900 px;
this comes from the full-page screenshot. The mockups and this review have the same
author, so a second look by a person is worth more than usual.

## Findings

#### U1 · MINOR · The focus after "Keep recipe" is only described for the normal case
- Source: Editor opens the menu by tap, then keeps the recipe, or the delete fails; WCAG 2.4.3 (focus order) and the acceptance criterion on the focus
- Evidence: `detail-menu-390.png` and `delete-390.png`; README "Behavior"; source of the PrimeVue 4 `Menu`: it returns the focus to its button before the action only for Enter and Space, not for a click or tap (read in the source, not tried in the browser)
- Problem: After a tap the focus can be on the menu list, which is removed. After "Keep recipe" it would then be lost, and a keyboard or screen reader user starts at the top of the page. The README also does not say where the focus goes after Escape in the dialog or after a failed delete.
- Suggestion: Write in the README: after "Keep recipe", Escape and a failed delete the focus is on "⋯", no matter if the menu was used by tap, mouse or keyboard. Each case gets a browser check.
- Decision: adopt
- Outcome: done – The README names all three cases and asks for a browser check for each; the mockup does it after "Keep recipe" and Escape, by tap and by keyboard. It has no failed delete to try.

#### U2 · MINOR · With the keyboard the menu stays open behind the focus
- Source: Keyboard user opens the menu and presses Tab; WAI-ARIA menu button pattern, Nielsen 4 (consistency and standards)
- Evidence: `detail-menu-390.png`; measured: after Tab the focus is on "chefkoch.de" and the menu is still open
- Problem: The open menu covers the page while the user is already somewhere else. The PrimeVue `Menu` closes on Tab, so mockup and app would differ.
- Suggestion: Tab closes the menu. Add this to the mockup and to "Behavior" in the README.
- Decision: adopt
- Outcome: done – Tab closes the menu in the mockup and moves from "⋯" to the next element; the README says so.

#### U3 · MINOR · The button "⋯" does not show that its menu is open
- Source: Planner on the desktop, editor on the phone; Nielsen 1 (visibility of system status)
- Evidence: `detail-menu-390.png` and `detail-menu-1280.png` compared with `detail-390.png`, button "⋯"
- Problem: The button looks the same with the menu open and closed. The menu is a separate white box, so it is not clear at once where it belongs and that a second tap closes it.
- Suggestion: While the menu is open, the button has the background `--primary-soft`, as on hover.
- Decision: adopt
- Outcome: done – "⋯" has the light green background while the menu is open and is white again when it is closed.
