# UX review of mockups for issue #50: meal prep

Reviewed 2026-12-28 against issue #50 and the README. Screenshots rendered at 390, 768
and 1280 px with `npm --prefix frontend run screenshot -- docs/design/issue-50-meal-prep`;
overflow, contrast and the hit area of the switch also measured at 320 px. The Inter web
font loaded. No page overflows. The hit area of the switch is 48×44 px, the space key
toggles it, and it has a contrast of 3.6:1 (off) and 5.9:1 (on) on white. The text of the
mark has 7:1, the hint 4.8:1. The mockups and this review have the same author, so a
second look by a person is worth more than usual.

## Findings

#### U1 · MINOR · In the filter panel the switch breaks the two columns
- Source: Planner scans the panel for a filter; Nielsen 4 (consistency and standards)
- Evidence: `filters-390.png` and `filters-1280.png`, rows "Meal prep", "Time" and "Effort"
- Problem: All other groups have the name at the left edge and the current value at the right edge ("Time … Any time"). Only "Meal prep" has its state on the left and its name indented by 60 px, so the name is easy to miss when scanning down the left edge.
- Suggestion: In the filter panel put the name and hint on the left and the switch at the right edge. In the form the switch stays on the left, because on a desktop the right edge is too far from the name.
- Decision: adopt
- Outcome: done – In the filter panel the name starts at the same left edge as "Time", and the switch ends at the same right edge as "Any time"; in the form the switch stays on the left.

#### U2 · MINOR · Tapping the hint does nothing
- Source: Editor and planner on the phone tap the row instead of the small switch; Nielsen 7 (flexibility and efficiency of use)
- Evidence: `new-390.png` section "Details" and `filters-390.png` row "Meal prep"; measured: a tap on the name toggles the switch, a tap on the hint does not
- Problem: Name and hint look like one block, but only the name and the switch react. A tap on the lower half of the text seems to be ignored.
- Suggestion: Make the whole text block toggle the switch. The screen reader name stays "Meal prep", and the hint stays its description.
- Decision: adopt
- Outcome: done – Name and hint are one label and a tap on either toggles the switch; the browser still reports the name "Meal prep" and the hint as its description.

#### U3 · MINOR · With the filter off, the hint reads like the current state
- Source: Planner opens the panel with the switch off; Nielsen 1 (visibility of system status)
- Evidence: `filters-390.png`, hint "Only recipes that are good to cook ahead."
- Problem: The sentence describes the effect of the switch, but does not say so. With the switch off it can be read as "the list shows only these recipes".
- Suggestion: Write it as an action: "Show only recipes to cook ahead."
- Decision: adopt
- Outcome: done – The hint in filters.html is now "Show only recipes to cook ahead." and fits on one line, also at 320 px.

#### U4 · IDEA · Without a filter the overview does not show which dishes suit meal prep
- Source: Planner compares dishes for the week on the overview; Nielsen 6 (recognition rather than recall)
- Evidence: `overview-1280.png` compared with `overview-mark-1280.png`, tag row of the cards
- Problem: Time, effort and the kids' rating are on the card, meal prep is not. A planner who wants a mix of both kinds must open the recipes or switch the filter on and off. Against the mark: about 4 of 10 recipes of the real collection would have it, so it adds one more item to many cards that are already full.
- Suggestion: Leave the mark out for now. The filter answers the question of the issue, and the mark can be added later without a change to the data.
- Decision: adopt
- Outcome: done – The cards have no mark; overview-mark.html is removed, and the README records the rejected variant.
