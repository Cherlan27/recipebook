# UX review: mockups for issue #25 (recipe form)

Reviewed the mockup pages in this folder as rendered at 390, 768 and 1280 px,
plus the HTML and CSS sources and the README decisions. Both open questions
from the README are answered by U9 and U10. Set each `Decision:` to `adopt`
or `skip` before `/ux-review apply`.

#### U1 · MAJOR · No saving state; a double tap can create a duplicate recipe
- Source: Editor, typing many recipes from the paper book; Nielsen heuristic 5 (error prevention); README "Create" rule
- Evidence: `new-390.png`, action bar with "Create recipe"; `errors-390.png` shows no saving state either
- Problem: Nothing shows what happens after "Save" or "Create recipe" is pressed. A second tap sends a second request and creates a duplicate recipe. Numbers cannot be renumbered in the app, so duplicates can only be cleaned up by deleting. Double taps are likely exactly in the batch entry workflow the form serves.
- Suggestion: Add a saving state to the mockups: disable the submit button and show a spinner or "Saving …" label until the server answers.
- Decision: adopt
- Outcome: done – state 3 in `errors.html` shows the disabled submit button with a spinner and "Saving …", and the README records the rule.

#### U2 · MINOR · Tag suggestion list can grow past the screen and cover the form
- Source: Editor, adding a tag on the phone
- Evidence: `edit-390.png`, open suggestion list over the Details card
- Problem: The list has no max height. With many existing tags it grows taller than a phone screen, hides the Time, Serves and Effort fields, and its lower items are out of reach. Even with few tags it covers the Details labels while open.
- Suggestion: Cap the list at about 280 px and let it scroll; keep the tag input visible above the list.
- Decision: adopt
- Outcome: done – `.suggestions` in `form.css` is capped at 280 px and scrolls; the README records the cap.

#### U3 · MINOR · Enter can add a highlighted existing tag instead of the typed text
- Source: Editor, creating a new tag; WAI-ARIA combobox pattern (aria-activedescendant)
- Evidence: `edit-390.png`, input "f" with "family" highlighted and "Add new tag “f”" below
- Problem: The hint says "Enter or comma adds the tag", but Enter picks the highlighted suggestion. A user who types a new tag name and presses Enter silently gets "family" instead. The input also has no `aria-activedescendant`, so screen readers do not announce the highlighted option.
- Suggestion: Record in the README: Enter adds the highlighted row, and the "Add new tag …" row is highlighted when the typed text matches no existing tag exactly. Set `aria-activedescendant` on the input in the implementation reference.
- Decision: adopt
- Outcome: done – the README records the Enter behaviour, `edit.html` sets `aria-activedescendant` on the input, and the field hint now says Enter adds the highlighted tag.

#### U4 · MINOR · Empty Kids' favorite looks like a second "−" button
- Source: Editor, filling the create form; systematic check of the stepper
- Evidence: `new-390.png`, Details card, Kids' favorite row
- Problem: The empty input shows the placeholder "–" between the "−" and "+" buttons. Both dashes look alike, so the input does not read as a field and users may tap the wrong control. It is also undefined what "−" and "+" produce from the empty state.
- Suggestion: Use a lighter, clearly field-like placeholder (e.g. "0–10") and define in the README the value both buttons produce from an empty input.
- Decision: adopt
- Outcome: done – all four form copies use the placeholder "0–10" and the README defines that from an empty field + gives 1 and − gives 0 (corrected by the coordinator).

#### U5 · MINOR · Chip remove button misses the 44 px target rule
- Source: WCAG 2.5.5 target size; the README rule "Inputs: … at least 44 px high"
- Evidence: `edit-390.png`, chips "main" and "pasta" in the tag field
- Problem: The × button of a chip is a 28 px target. Removing a tag with a busy hand is error-prone; a miss lands on the input or on a neighbouring chip.
- Suggestion: Keep the chip small but enlarge the × hit area to 44×44 px with transparent padding or an offset overlay.
- Decision: adopt
- Outcome: done – the chip button keeps its 28 px look and gains a 44×44 px transparent overlay via `::after` in `form.css`.

#### U6 · MINOR · Delete dialog: tab order differs from visual order on the phone
- Source: WCAG 2.4.3 focus order; keyboard walk of `delete.html`
- Evidence: `delete-390.png`, dialog buttons "Keep recipe" above "Delete recipe"
- Problem: The DOM order is "Delete recipe" first, then "Keep recipe"; `column-reverse` paints "Keep recipe" on top only on the phone. Keyboard users tab to the destructive button first, which contradicts the safe default focus and the visual order.
- Suggestion: Put "Keep recipe" first in the DOM at all widths so tab order and visual order match.
- Decision: adopt
- Outcome: done – "Keep recipe"/"Keep editing" is first in the DOM in `delete.html` and `discard.html`; `.dialog .buttons` paints it on top on the phone and left of the danger button from 640 px.

#### U7 · MINOR · No error example for a 422 on a field other than the name
- Source: README error rule "API 422 messages appear under the field they name"
- Evidence: `errors-390.png`, only two states: name missing and server silence
- Problem: The promised placement, icon and wording for a field-level 422 (e.g. an invalid time or serves value) are not shown anywhere. The implementer has no reference outside the name case.
- Suggestion: Add a third state to `errors.html`: a 422 on "Time", shown as a message under the input and a link in the summary.
- Decision: adopt
- Outcome: done – state 4 in `errors.html` shows a 422 on Time: the message under the input, the summary link, and the error styling on the field.

#### U8 · MINOR · Unbalanced markup in the errors mockup source
- Source: Source review of the mockup files, which serve as the implementation reference
- Evidence: `errors-768.png`, state 2 tag field (renders correctly, but the source markup is unbalanced)
- Problem: In state 2 the tag field closes two `</div>` for one opening `.tag-field` div. Browsers repair it silently, but the imbalance can travel into the implementation.
- Suggestion: Remove the extra `</div>` in the state 2 tag field of `errors.html`.
- Decision: skip – checked: all seven pages have balanced markup, the finding is wrong

#### U9 · IDEA · Open question 1: keep the labeled Edit/Delete row on the phone
- Source: README open question "Icon buttons in the orange header would save space but have no text"; Cook at the stove persona
- Evidence: `detail-390.png`, full-width Edit and Delete buttons above the title
- Problem: The two buttons take one full row, but the page has the room and the text is unambiguous. Icon-only buttons in the header would save that row yet need icons or tooltips and raise the mistap risk on "Delete", the most destructive action in the app.
- Suggestion: Keep the labeled full-row buttons on phone and tablet; do not move Edit/Delete into the header.
- Decision: adopt
- Outcome: done – no layout change; the README records the decision under "Resolved from the UX review" and the open question is removed.

#### U10 · IDEA · Open question 2: add "Save and add another" for batch entry
- Source: README open question; Editor persona, transcribing a paper recipe book
- Evidence: `new-390.png`, action bar with only "Cancel" and "Create recipe"
- Problem: Typing in many recipes one by one means: create, land on the detail page, back to the overview, "New recipe" again, re-scan the page. Each recipe costs four extra taps.
- Suggestion: Add "Save and add another" as a secondary button in the action bar of `new.html`: save, clear the form, stay on the page, show a success toast. Keep "Create recipe" as the primary action.
- Decision: skip – no batch entry needed for now

#### U11 · IDEA · Desktop name and tag inputs stretch to about 1090 px
- Source: Planner and Editor on desktop; systematic check at 1280 px
- Evidence: `new-1280.png`, Recipe card with full-width name and tag inputs
- Problem: The inputs span the whole content width, so the eye travels far between the typed end of a value and the label. The wide tag field also pushes the suggestion list far apart from its left edge.
- Suggestion: Cap the name and tag inputs at about 640 px on desktop.
- Decision: adopt
- Outcome: done – the name and tag inputs are capped at 640 px from 1024 px in `form.css`.

#### U12 · IDEA · Stepper buttons have no end-of-range feedback
- Source: Systematic check of the Kids' favorite stepper
- Evidence: `edit-390.png`, Kids' favorite at 9 with "−" and "+" both active
- Problem: Nothing shows that "−" and "+" stop at 0 and 10. A user at the limit gets no response and may think the control is broken.
- Suggestion: Specify in the README that a button is disabled at its bound (0 or 10).
- Decision: adopt
- Outcome: done – the README and the Kids' hint state that a button is disabled at its bound; `edit.html` shows "+" disabled at 10.
