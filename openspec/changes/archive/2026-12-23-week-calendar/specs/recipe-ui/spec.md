## ADDED Requirements

### Requirement: The recipe page shows when the recipe is planned
The recipe page SHALL show "Last planned" with the latest day up to today and "Next planned" with the first day after today. Today SHALL be shown as "Today". The year SHALL be shown only if it is not the current one. A value without a day SHALL be hidden. If the days cannot be loaded, the recipe SHALL still be shown.

#### Scenario: Last and next day
- **GIVEN** today is 23 December 2026 and the recipe is planned for 3, 23 and 29 December
- **WHEN** the recipe page opens
- **THEN** it shows "Last planned Today" and "Next planned Tue 29 Dec"

#### Scenario: Day in another year
- **GIVEN** the recipe was planned only for 3 December 2025
- **WHEN** the recipe page opens on 23 December 2026
- **THEN** it shows "Last planned Wed 3 Dec 2025" and no "Next planned"

#### Scenario: Planned days cannot be loaded
- **WHEN** the request for the planned days fails
- **THEN** the recipe is shown without planned days

### Requirement: A recipe is planned from its page
"Plan" SHALL open a month view in which the user chooses a day, also a past one. It SHALL open on the first day from today on without this recipe, mark the days that already have this recipe, and name the recipes already planned on the chosen day. If the chosen day already has this recipe, the dialog SHALL say so and SHALL NOT plan it again. After planning, the dialog SHALL close, a toast SHALL name the day and the planned days SHALL be updated.

#### Scenario: Recipe is planned
- **GIVEN** the date dialog of "Lasagne" and "Curry" planned for 26 December 2026
- **WHEN** the user chooses the 26th and activates "Plan for 26 Dec"
- **THEN** the dialog names "Curry" before, then closes, and the toast "Planned for Sat 26 Dec." appears

#### Scenario: Day already has the recipe
- **GIVEN** the recipe is planned for 29 December
- **WHEN** the user chooses the 29th
- **THEN** the dialog says that this recipe is already planned and the button is disabled

#### Scenario: Suggested day
- **GIVEN** today is 23 December and the recipe is planned for today
- **WHEN** the date dialog opens
- **THEN** 24 December is chosen, and the 23rd is marked as planned, also for screen readers

#### Scenario: Planning fails
- **WHEN** the user plans a day and the request fails
- **THEN** the dialog stays open with the chosen day and says "Could not plan the recipe."

### Requirement: A recipe opened from the calendar leads back to it
A recipe page opened from the calendar SHALL show the back link "Calendar" to the same week instead of "All recipes". Otherwise the link SHALL stay "All recipes".

#### Scenario: Opened from the calendar
- **GIVEN** the calendar shows the week from 7 December 2026
- **WHEN** the user opens a recipe there and activates "Calendar" in the page
- **THEN** the week from 7 December 2026 is shown again

#### Scenario: Opened from the overview
- **WHEN** the user opens a recipe from the overview
- **THEN** the back link is "All recipes" and opens the overview

## MODIFIED Requirements

### Requirement: Deleting asks first
"Delete" in the detail view SHALL open a confirmation that names the recipe. The safe choice "Keep recipe" SHALL have the focus when the confirmation opens. Only "Delete recipe" SHALL delete; afterwards the overview opens. If the recipe is planned for today or later, the confirmation SHALL name the first two of these days, then the number of further days, and SHALL say that the calendar keeps the name. Past days SHALL NOT be mentioned.

#### Scenario: Delete confirmed
- **GIVEN** the detail view of "Spaghetti bolognese"
- **WHEN** the user activates "Delete" and then "Delete recipe"
- **THEN** the API receives a delete request for this recipe
- **AND** the overview opens

#### Scenario: Delete cancelled
- **WHEN** the user activates "Delete" and then "Keep recipe"
- **THEN** no delete request is sent and the detail view stays

#### Scenario: Recipe is still planned
- **GIVEN** today is 23 December 2026 and the recipe is planned for 3, 23 and 29 December and three later days
- **WHEN** the user activates "Delete"
- **THEN** the confirmation says "It is still planned for today, Tue 29 Dec and 3 more days." and that the calendar keeps its name

#### Scenario: Recipe is not planned any more
- **GIVEN** the recipe is planned only for past days, or its days could not be loaded
- **WHEN** the user activates "Delete"
- **THEN** the confirmation does not mention the calendar
