# UX review of the mockups for issue #10

Reviewed on 2026-12-22 at 390, 768 and 1280 px. The Inter web font loaded in
all screenshots. Findings answer the three questions in the "Open for the UX
review" section of the README (U1, U7, U8).

#### U1 · MAJOR · The "Show 3 recipes" button contradicts apply-at-once
- Source: README "Open for the UX review" question 1; Planner picking a dish on the phone
- Evidence: `filters-390.png`, panel footer; `filters-768.png`, footer and list behind the panel
- Problem: Changes apply at once, but a primary button labelled with a result count reads as the only way to apply them. On the phone the sheet covers the whole list, so the user sees no effect of a change and may doubt it took or fiddle more; the button's real job is closing the panel.
- Suggestion: Keep apply-at-once and make the footer button an unambiguous close action: keep the count in the label ("Show 3 recipes") but record in the README that it only closes the panel and never gates the results.
- Decision: adopt
- Outcome: done – The README "Panel behavior" decision now states that the button only closes the panel and never gates the results; the label keeps its count.

#### U2 · MAJOR · No loading state for backend-filtered results
- Source: systematic check "states: loading"; README decision "filtering happens in the backend … waits about 300 ms"
- Evidence: `states-390.png`, the three drawn states; `overview-768.png`, result count "3 of 7 recipes"
- Problem: Every panel change and every debounced keystroke fires a new request. On a slow home server (Raspberry Pi, per the issue's Definition of Done) the list and the count stay stale with no sign that a request is in flight; the user cannot tell "applied" from "pending" and the live region never announces it.
- Suggestion: Add a fourth state to `states.html`: the list dimmed or with a spinner while a request is in flight, the result count reading "Searching …", and a note that a late answer simply replaces the list.
- Decision: adopt
- Outcome: done – `states.html` has state 4 (dimmed list via `.cards.busy`, count "Searching …", note that a late answer replaces the list) and the README page table lists it.

#### U3 · MINOR · Use count on a selected tag chip fails contrast
- Source: WCAG 1.4.3 contrast
- Evidence: `filters-390.png`, selected chip "main 4" under "Most used"
- Problem: `.opt .uses` is white at 0.8 opacity on `--primary` (#c2410c), about 3.9:1 at 13 px, below the 4.5:1 AA limit; the count on the filled chip is hard to read, especially at arm's length.
- Suggestion: Drop the opacity for the selected chip so the count is pure white (5.2:1), or set the count to `--primary-soft` on the selected chip.
- Decision: adopt
- Outcome: done – `filter.css` drops the opacity for the count on a selected chip, so it is pure white (5.2:1).

#### U4 · MINOR · Tag count format differs between quick picks and suggestions
- Source: consistency of texts and labels
- Evidence: `filters-tags-390.png`, "pasta 2" in "Most used" vs "spicy — 1 recipe" in the suggestions
- Problem: The same "how many recipes carry this tag" number appears as a bare number among the quick picks and as "1 recipe" in the "Other tags" suggestions; users can read the two formats as different kinds of count.
- Suggestion: Use one format in both places, e.g. the bare number, with the meaning stated once by the "Most used" / "Other tags" labels.
- Decision: adopt
- Outcome: done – The "Other tags" suggestions in `filters-tags.html` now show the bare number like the quick picks.

#### U5 · MINOR · Encoding of the unbounded "120+" stop is undefined
- Source: README decision "the backend gets a lower and an upper bound per field; '120+' has no upper limit"; the URL example `#/?q=soup&tags=main&time=60`
- Evidence: `filters-390.png`, Time ticks "120+"
- Problem: A range needs two bounds, but the README URL example shows a single `time=60` and neither README nor mockup says how "From 90 min" (upper stop "120+", no upper limit) is encoded in the URL and in the query parameters; the proposal has to guess.
- Suggestion: Define the encoding in the README now, e.g. `time=90-120` with the upper bound left empty when unbounded (`time=90-`), and fix the example accordingly.
- Decision: adopt
- Outcome: done – The README defines `field=lower-upper` for URL and query (empty upper bound for "120+", full range sends no parameter) and the example reads `time=15-60` (corrected by the coordinator: effort uses the stored values 1–3, `effort=1-2`).

#### U6 · MINOR · Which thumb moves when both sit on the same stop is undefined
- Source: README "the thumbs cannot pass each other" and the value text "Medium only"; Cook at the stove with one thumb busy
- Evidence: `filters-768.png`, Effort slider (3 stops)
- Problem: Both thumbs can rest on one stop ("Medium only"). Two thumbs then sit on the same pixel and a pointer drag grabs only one of them, with no way to tell which; Effort has only three stops, so this state comes up often.
- Suggestion: Record the rule for the implementation: with equal thumbs, a drag toward lower values moves the "from" thumb, a drag toward higher values moves the "to" thumb, and cover it with a frontend test.
- Decision: adopt
- Outcome: done – The README slider decision records the drag rule for equal thumbs and that a frontend test covers it.

#### U7 · IDEA · Slider stops and thumb precision are right, keep them (README question 2)
- Source: README "Open for the UX review" question 2
- Evidence: `filters-390.png`, the Time, Effort and Kids' favorite sliders
- Problem: The stops fit the data: Time's 8 stops (0 to 120+) span realistic cooking times, Effort's 3 stops are the 3 levels, Kids' 11 stops match the 0–10 rating. On the phone Kids' 11 stops leave about 35 px per stop; the 28 px thumbs with 44 px hit areas stay reachable, but neighbouring stops are tight for a fingertip.
- Suggestion: Keep the stops; note in the README that the implementation must keep the 44 px hit area on the thumbs on the phone width.
- Decision: adopt
- Outcome: done – The README keeps the stops and now states that the implementation must keep the 44 px hit area on the thumbs at phone width.

#### U8 · IDEA · "Most used" plus "Other tags" is clear; keep chosen rare tags in the field (README question 3)
- Source: README "Open for the UX review" question 3
- Evidence: `filters-tags-1280.png`, "Other tags" field with open suggestions; `overview-768.png`, chip row above the list
- Problem: The split reads clearly. A chosen rare tag only lives as a chip inside the "Other tags" field; a user who forgets it must open the panel to see it is active, and the quick picks never mark it.
- Suggestion: Answer the question with "keep quick picks static": ensure a chosen rare tag stays a removable chip in the "Other tags" field and also appears in the overview chip row, so it is visible in both places without joining "Most used".
- Decision: adopt
- Outcome: done – The README tags decision records that a chosen rare tag stays a removable chip in the "Other tags" field and appears in the overview chip row, never joining "Most used".