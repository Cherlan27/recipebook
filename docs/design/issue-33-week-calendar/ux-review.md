# UX review of mockups for issue #33: week calendar

Reviewed 2026-12-23 against issue #33. Screenshots rendered at 390, 768 and
1280 px with `npm --prefix frontend run screenshot -- docs/design/issue-33-week-calendar`;
layout and target sizes also measured at 320, 640 and 1024 px. The Inter web font
loaded. Dialogs that end before the page does in full-page screenshots are a
rendering artifact, not a finding. The mockups and this review have the same
author, so a second look by a person is worth more than usual.

U10 and U11 answer the two questions in "Open for the UX review" of the README.

## Findings

#### U1 · MAJOR · The way back from a recipe leads to the overview, not to the week
- Source: Planner opens Thursday's recipe from the calendar and wants to go on planning; Nielsen 3 (user control); issue criterion "back leads to the same week"
- Evidence: `detail-390.png` and `detail-1280.png`, back link "All recipes"
- Problem: The recipe page always offers "All recipes" and marks "Recipes" as active. Only the browser's back button returns to the week; the visible link leads elsewhere, and "Calendar" opens the current week.
- Suggestion: When the recipe was opened from the calendar, the link reads "Calendar" and returns to the same week and scroll position. Add this state as a mockup.
- Decision: adopt
- Outcome: done – `detail-from-calendar.html` has the link "Calendar"; the README requires the same week and scroll position.

#### U2 · MAJOR · "Undo" can disappear before it is used
- Source: Cook at the stove removes the wrong recipe with one tap; WCAG 2.2.1 (timing adjustable)
- Evidence: `states-390.png`, state 4; `×` directly next to the recipe link in `calendar-390.png`
- Problem: Removing asks no question, so "Undo" is the only protection. The README gives no duration, and success toasts in the app close after 3 seconds, which is too short to read, decide and tap.
- Suggestion: Define at least 10 seconds for toasts with an action, and pause the time while the toast has the pointer or the focus.
- Decision: adopt
- Outcome: done – the README sets at least 10 seconds for toasts with an action and stops the time on pointer or focus.

#### U3 · MAJOR · Failed remove, undo and plan are not shown
- Source: systematic check "states: error"; issue criterion "load and save errors are shown"
- Evidence: `states-390.png`, state 5 covers only adding from the calendar; `plan-390.png`
- Problem: It is open whether a recipe comes back when removing fails, and whether the date dialog stays open when planning fails. The picker also has no loading and no load-error state.
- Suggestion: Add to `states.html`: "Could not remove …" with the recipe back in its place, the date dialog with an error inside and the chosen day kept, and the picker while loading and after a load error.
- Decision: adopt
- Outcome: done – `states.html` has the states 8, 9 and 11 to 13; the README says that the calendar shows the state of the server again.

#### U4 · MINOR · The picker does not show the kids' rating
- Source: Planner compares time, effort and the kids' rating
- Evidence: `add-390.png`, `add-1280.png`, right column of the list
- Problem: The picker shows time and effort only. To plan a meal the children like, the user has to leave the calendar and look it up.
- Suggestion: Show the rating as a third value, on the phone in a second line below the name: "40 min · Medium · Kids 7/10".
- Decision: adopt
- Outcome: done – the picker shows time, effort and the kids' rating, on the phone below the name.

#### U5 · MINOR · The recipe page starts much later on the phone
- Source: Cook at the stove opens a recipe on the phone
- Evidence: `detail-390.png`: the ingredients start at about 440 px of the page
- Problem: The navigation row (48 px) and the plan row (79 px) push the ingredients down. While cooking, planning data is not needed, but it takes the best place.
- Suggestion: On the phone, put "Last planned" and "Next planned" into one line without the year and make "Plan" a smaller secondary button in it.
- Decision: adopt
- Outcome: done – one line and a quiet "Plan" button on the phone; the ingredients start about 20 px earlier. The navigation row stays, so the gain is small.

#### U6 · MINOR · The date dialog hides where the recipe is already planned
- Source: Planner plans from the recipe page; Nielsen 6 (recognition rather than recall)
- Evidence: `plan-390.png` compared with `plan-taken-390.png`: the 29th looks like every other day until it is chosen
- Problem: The user learns only after a tap that a day is taken by this recipe. The README also does not say which day is chosen when the dialog opens.
- Suggestion: Mark days on which this recipe is planned with a dot and a text for screen readers. Open with the next day from today on that does not have this recipe.
- Decision: adopt
- Outcome: done – dots mark the days with this recipe, with a text for screen readers; the README sets the day that is chosen at the start.

#### U7 · MINOR · No confirmation after planning
- Source: Nielsen 1 (visibility of system status); the app confirms saves and deletes with a toast
- Evidence: `add-390.png`, `plan-390.png`; no page shows the moment after success
- Problem: After "Plan for 26 Dec" the dialog closes. If a nearer date is already planned, "Next planned" does not change and nothing shows that it worked.
- Suggestion: Show the toast "Planned for Sat 26 Dec." on the recipe page. In the calendar the new entry is enough, but screen readers need a status message.
- Decision: adopt
- Outcome: done – `states.html` has state 10 with the toast "Planned for Sat 26 Dec."; in the calendar the toast is for screen readers only.

#### U8 · MINOR · Buttons and focus are unclear without sight
- Source: WCAG 2.4.6 (labels), 2.4.3 (focus order)
- Evidence: `calendar.html`, `aria-label="Remove Lentil soup"`; README "Keyboard"
- Problem: The same recipe on two days gives two buttons with the same name. After removing, the focused button is gone and the README does not say where the focus goes.
- Suggestion: Name the day: "Remove Lentil soup from Monday 21 December". After removing, move the focus to "Add" of the same day.
- Decision: adopt
- Outcome: done – the "Remove" buttons name the day; the README moves the focus to "Add" of that day.

#### U9 · MINOR · Several texts leave cases open
- Source: systematic check "texts and labels", "missing values"
- Evidence: `calendar-past-390.png`, "Deleted"; `delete-390.png`, list of dates; `states-390.png`, state 2
- Problem: "Deleted" can be read as "this entry was deleted". The delete dialog names every date, which gets long for a weekly dish. "Add" is active while the week is loading, when the picker cannot know what is already planned.
- Suggestion: Write "Recipe deleted". Name at most two dates, then "and 3 more days". Disable "Add" until the week is loaded.
- Decision: adopt
- Outcome: done – "Recipe deleted", two dates and "and 3 more days", and "Add" is disabled in state 2.

#### U10 · IDEA · Two rows that look like tabs are acceptable (README question 2)
- Source: Nielsen 4 (consistency); Kids and family on the phone
- Evidence: `detail-390.png`, "Recipes / Calendar" and "Ingredients (4) / Steps (3)"
- Problem: Both rows have two halves and a line below the active one. They differ in color, icons and place: dark header at the top, white area directly above its content.
- Suggestion: Keep both. Do not make the areas white later, because the dark ground is what separates them.
- Decision: adopt
- Outcome: done – the README accepts both rows and requires the dark header.

#### U11 · IDEA · Keep "Next planned" (README question 1)
- Source: Planner on the recipe page
- Evidence: `detail-390.png`, plan row
- Problem: Without it, a recipe planned for next week looks unplanned on its own page, and two people can plan it twice in the shared plan.
- Suggestion: Keep the line and add it to the acceptance criteria of the issue.
- Decision: adopt
- Outcome: done – the line stays, the reason is in the README, and issue #33 has the criterion.

#### U12 · IDEA · Changes by another person appear only after a reload
- Source: Two people plan the shared week at the same time
- Evidence: issue decision "one shared plan"; no page covers it
- Problem: A calendar left open on the tablet shows an old plan.
- Suggestion: Load the week again when the page becomes visible. If the recipe was already added by the other person, treat adding as success.
- Decision: adopt
- Outcome: done – the README describes loading again and adding twice.

## Notes (no finding)

- **Contrast:** the lowest computed value is 4.76:1 (inactive "Steps" tab), so all
  active text passes WCAG AA. The disabled button in `plan-taken.html` is exempt.
- **Target size:** all new buttons are at least 44 × 44 px, except the days of the
  month at 320 px (35 × 44 px). That is above the 24 px of WCAG 2.2 AA.
- **Layout:** no horizontal overflow from 320 to 1280 px; long names wrap.
- **Navigation:** three areas fit at every width; the README covers four.
