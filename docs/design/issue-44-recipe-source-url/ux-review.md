# UX review of mockups for issue #44: recipe source

Reviewed 2026-12-28 against issue #44 and the decisions in the README. Screenshots
rendered at 390, 768 and 1280 px with
`npm --prefix frontend run screenshot -- docs/design/issue-44-recipe-source-url`; overflow,
target sizes and contrast also measured at 320 px. The Inter web font loaded in the
screenshots. No page overflows, the source link is 44 px high, and label, link and hint
have a contrast of at least 4.7:1 on white. The mockups and this review have the same
author, so a second look by a person is worth more than usual.

## Findings

#### U1 · MINOR · The form does not show that `https://` can be left out
- Source: Editor types an address by hand; Nielsen 6 (recognition rather than recall)
- Evidence: `new-390.png` and `states-390.png` state 1, field "Source"
- Problem: The app completes a missing `https://`, but the placeholder and the error message both show a full address. The editor types more than needed. On the phone the placeholder is also cut off ("lentil-so").
- Suggestion: Use the short example `www.example.com/soup` in the placeholder and in the error message.
- Decision: adopt
- Outcome: done – The placeholder is now `e.g. www.example.com/soup` in new.html, edit.html and states.html, and fits on the phone.

#### U2 · MINOR · The error does not help when text around the address was pasted
- Source: Editor pastes from the "Share" function of a phone app, which can add a title before the address; Nielsen 9 (help users recover from errors)
- Evidence: `states-390.png`, state 1, message under the field
- Problem: For "Spaghetti bolognese https://www.example.com/soup" the message says "This is not a web address", although the editor sees one. "Leave the field empty" also repeats the hint directly above.
- Suggestion: Change the message to "This is not a web address. Enter only the address, for example www.example.com/soup."
- Decision: adopt
- Outcome: done – The error text in states.html state 1 now reads "This is not a web address. Enter only the address, for example www.example.com/soup." in the alert and under the field.

#### U3 · MINOR · The source sticks to the tags when it wraps
- Source: Cook at the stove looks for the source on the phone; Nielsen 8 (aesthetic and minimalist design)
- Evidence: `states-390.png`, states 2 and 3
- Problem: The touch area of the link starts 8 px above the end of the tags, so the text stands close under them, while the other rows are 14 px apart. The two rows read as one block.
- Suggestion: Add a row gap of 8 px between the tags and a wrapped source. The one-line layout stays the same.
- Decision: adopt
- Outcome: done – The row gap of `.meta-row` is 16 px, so a wrapped source has 8 px more space to the tags; the one-line layout is unchanged and the link stays 44 px high.
