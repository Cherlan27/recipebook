# UX review of mockups for issue #4: recipe photo

Reviewed 2026-12-23 against issue #4 and the decisions in the README. Screenshots
rendered at 390, 768 and 1280 px with
`npm --prefix frontend run screenshot -- docs/design/issue-4-recipe-photo`; layout and
target sizes also measured at 320 px. The Inter web font loaded. No page overflows,
and all buttons and links in the content are at least 44 px high. The mockups and
this review have the same author, so a second look by a person is worth more than
usual. The photos are drawings; real photos can look busier.

## Findings

#### U1 · MAJOR · A photo the server rejects does not say that the recipe is saved
- Source: Editor creates a recipe with a damaged photo; Nielsen 1 (visibility of system status)
- Evidence: `states-390.png`, state 5
- Problem: The server sees the photo only after the recipe is saved. State 5 shows just "This photo could not be read". The editor believes that nothing was saved, and may leave and enter the recipe again.
- Suggestion: Show the alert of state 7 here too: "The recipe is saved, but the photo is not", with the reason "This photo could not be read. Choose another one." Do not offer "Try again", because the same file fails again.
- Decision: adopt
- Outcome: done – state 5 shows the "recipe is saved" alert with the reason and no "Try again".

#### U2 · MAJOR · "Try again" can lose later changes to the recipe
- Source: Editor corrects an ingredient after the upload failed, then presses "Try again"; Nielsen 5 (error prevention)
- Evidence: `states-390.png`, state 7, action bar; README, "If only the photo fails"
- Problem: The README says that "Try again" sends only the photo, but the other fields can still be edited. Such a change would be lost without a message.
- Suggestion: "Try again" saves changed fields first and then sends the photo. "Leave without photo" asks the usual discard question if fields were changed.
- Decision: adopt
- Outcome: done – the README defines that changed fields are saved first and that leaving asks the discard question.

#### U3 · MAJOR · The photo pushes the ingredients down on the phone
- Source: Cook at the stove, phone on the counter
- Evidence: `detail-390.png` against `detail-no-photo-390.png`
- Problem: The first ingredient starts at 625 px instead of about 430 px with a one-line name. On an 844 px screen, less the browser bars, only a few ingredients are visible without scrolling.
- Suggestion: Reduce the photo on the phone from 180 to 140 px. That gives back 40 px, about one ingredient.
- Decision: adopt
- Outcome: done – the photo is 140 px high on the phone.

#### U4 · MAJOR · At the start, the overview on tablet and desktop is mostly empty frames
- Source: Planner compares dishes on the desktop on the first day; Nielsen 8 (minimalist design)
- Evidence: `overview-768.png`, second row; `overview-1280.png`
- Problem: No recipe has a photo after the release. Every card gets 160 to 180 px of green area, so about half as many recipes fit on the screen as today, without any gain.
- Suggestion: If none of the listed recipes has a photo, show no photo area at any width. As soon as one has a photo, the placeholders keep the rows aligned.
- Decision: adopt
- Outcome: done – `overview-no-photos.html` shows cards without a photo area; the README has the rule.

#### U5 · MINOR · "Discard new photo" does not say what happens to the old photo
- Source: Editor replaces a photo and changes their mind; Nielsen 6 (recognition)
- Evidence: `states-390.png`, state 1
- Problem: When the recipe already has a photo, it is not clear whether discarding brings it back or leaves the recipe without one. On the phone the button also wraps into a second row.
- Suggestion: Label it "Undo". It returns to the state before: the old photo, or no photo. Both buttons then fit into one row.
- Decision: adopt
- Outcome: done – the button is "Undo" and fits into one row on the phone.

#### U6 · MINOR · Error and hint are not connected to the button
- Source: WCAG 1.3.1 and 4.1.3, screen reader
- Evidence: `states.html`, states 3 to 5: the ids exist, but no `aria-describedby` uses them, and the error has no live role
- Problem: After the file dialog closes, a screen reader does not announce why the file was refused, and the button does not mention formats and size.
- Suggestion: Connect hint and error to the choose button with `aria-describedby`, give the error `role="alert"`, and keep the focus on the button.
- Decision: adopt
- Outcome: done – hint and error are connected with `aria-describedby`, the error has `role="alert"`, the README has the focus rule.

#### U7 · MINOR · The height of the recipe header depends on the photo on the tablet
- Source: Consistency
- Evidence: `detail-portrait-768.png` against `detail-768.png`
- Problem: A portrait photo makes the frame 280 px high instead of 210 px and leaves an empty area below "Next planned". The ingredients start 70 px lower.
- Suggestion: Use a fixed height of 210 px at this width for all photos.
- Decision: adopt
- Outcome: done – the photo is 210 px high on the tablet for every format.

#### U8 · MINOR · A photo that did not load looks like a design element
- Source: Nielsen 9 (recognize errors)
- Evidence: `states-390.png`, state 8
- Problem: Only screen readers get "The photo could not be loaded". Everybody else sees the same icon as for a missing photo.
- Suggestion: Show the text "Photo could not be loaded" below the icon on the recipe page. In the overview the icon alone is enough.
- Decision: adopt
- Outcome: done – state 8 shows "Photo could not be loaded".

#### U9 · IDEA · The whole photo cannot be seen
- Source: Kids and family look at a recipe
- Evidence: `detail-portrait-390.png`, `detail-portrait-1280.png`
- Problem: The frame cuts portrait photos strongly, and there is no way to see the rest.
- Suggestion: A tap on the photo on the recipe page opens it uncut in a dialog. This could also be a follow-up issue.
- Decision: skip
