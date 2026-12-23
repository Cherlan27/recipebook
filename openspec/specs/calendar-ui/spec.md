# calendar-ui Specification

## Purpose
Lets the family plan recipes for the days of a week, correct past days, and look up what was cooked, on phone, tablet and desktop.

## Requirements

### Requirement: The calendar shows one week
The calendar at `/calendar` SHALL show the days from Monday to Sunday with their planned recipes, name and time. Without a week in the address it SHALL show the current week. Today SHALL be marked with the word "Today". "Previous week", "Next week" and "Today" SHALL change the week. "Today" is the local date of the device.

#### Scenario: Current week
- **GIVEN** it is Wednesday, 23 December 2026
- **WHEN** the user opens the calendar
- **THEN** it shows "21 – 27 Dec 2026" with the days 21 to 27, and only the 23rd is marked as today

#### Scenario: Week over New Year
- **GIVEN** the week from 21 December 2026 is shown
- **WHEN** the user activates "Next week"
- **THEN** it shows "28 Dec – 3 Jan 2027" and the days from 28 Dec to 3 Jan

#### Scenario: Back to the current week
- **GIVEN** another week is shown
- **WHEN** the user activates "Today", or "Calendar" in the navigation
- **THEN** the current week is shown

### Requirement: The week is in the address
The address SHALL hold the shown week, so that a reload shows it again. An invalid week SHALL show the current week. Paging through weeks SHALL NOT add entries to the browser history.

#### Scenario: Address with a week
- **WHEN** the user opens `/calendar?week=2026-12-10`
- **THEN** the week from 7 to 13 December 2026 is shown

#### Scenario: Invalid week
- **WHEN** the user opens `/calendar?week=abc`
- **THEN** the current week is shown

### Requirement: The calendar opens at the right place
If today is not fully visible after loading the current week, the page SHALL scroll to it; "Today" SHALL do the same. Coming back from a recipe that was opened from the calendar SHALL show the same week at the same scroll position instead.

#### Scenario: Today is below the first screen
- **GIVEN** a phone on which today is below the first screen
- **WHEN** the calendar opens
- **THEN** today is at the top of the screen

#### Scenario: Back from a recipe
- **GIVEN** the user scrolled in the week from 7 December and opened a recipe there
- **WHEN** the user goes back with "Calendar" on the recipe page or with the browser
- **THEN** the week from 7 December is shown at the same scroll position

### Requirement: Recipes are added to a day
"Add" of a day SHALL open a picker that names the day and lists all recipes by name with time, effort and kids' rating. The search SHALL follow the rules of the overview. Choosing a recipe SHALL add it to the day and close the picker. Recipes already planned on that day SHALL be shown as "Already planned" and SHALL NOT be selectable. This SHALL work for past days too. While the week is loading, "Add" SHALL be disabled.

#### Scenario: Recipe is added
- **GIVEN** the picker of Thursday, 24 December
- **WHEN** the user searches "suppe" and chooses "Linsen Suppe"
- **THEN** the picker closes, Thursday shows "Linsen Suppe" after its other recipes, and screen readers are told

#### Scenario: Recipe is already planned
- **GIVEN** "Curry" is planned on Thursday
- **WHEN** the picker of Thursday opens
- **THEN** "Curry" is shown as "Already planned" and cannot be chosen

#### Scenario: Adding fails
- **WHEN** a recipe is chosen and the request fails
- **THEN** the day stays as it was and a toast says "Could not add “Curry”." with "Try again"

#### Scenario: Picker states
- **WHEN** the recipes are loading, cannot be loaded, do not match the search, or do not exist yet
- **THEN** the picker shows the loading state, "Recipes could not be loaded." with "Try again", "No recipe matches “sushi”.", or a hint with "New recipe"

### Requirement: Recipes are removed with undo
The remove button of an entry SHALL remove it at once and show a toast that names recipe and day, with "Undo". "Undo" SHALL add the recipe to the day again. Afterwards the focus SHALL be on "Add" of that day. An entry whose recipe was deleted cannot be added again; removing it SHALL ask first and offer no undo.

#### Scenario: Removed and undone
- **GIVEN** "Curry" is planned on Saturday, 26 December
- **WHEN** the user removes it and activates "Undo"
- **THEN** the toast says "“Curry” removed from Sat 26 Dec.", and after "Undo" Saturday shows "Curry" again

#### Scenario: Removing or undo fails
- **WHEN** the request to remove, or to undo, fails
- **THEN** the calendar shows the stored state again and a toast names the failure with "Try again"

#### Scenario: Entry was already removed by another person
- **WHEN** the user removes an entry that no longer exists on the server
- **THEN** it disappears without an error

#### Scenario: Entry of a deleted recipe
- **WHEN** the user removes an entry whose recipe was deleted
- **THEN** a question appears that says it cannot be undone; "Keep" keeps the entry, "Remove" removes it without "Undo"

### Requirement: Toasts with an action stay long enough
A toast with an action SHALL stay for at least 10 seconds. The time SHALL stop while the toast has the pointer or the focus.

#### Scenario: Focus stops the time
- **GIVEN** a toast with "Undo"
- **WHEN** "Undo" has the focus for 15 seconds
- **THEN** the toast is still there, and it closes some time after the focus has left

### Requirement: Entries lead to their recipe
An entry SHALL open its recipe. An entry whose recipe was deleted SHALL show its name and "Recipe deleted" and SHALL NOT be a link.

#### Scenario: Recipe is opened
- **WHEN** the user activates "Lasagne" on Monday
- **THEN** the recipe page of "Lasagne" opens

#### Scenario: Deleted recipe
- **GIVEN** the recipe of an entry was deleted
- **WHEN** the week is shown
- **THEN** the entry shows its name and "Recipe deleted" without a link

### Requirement: Loading, errors and changes by others are shown
While a week is loading the calendar SHALL show a loading state. If it cannot be loaded, it SHALL show "Calendar could not be loaded" with "Try again". Only the answer for the week shown last SHALL count. When the page becomes visible again, the week and today SHALL be updated. An ended session SHALL lead to the login page and back.

#### Scenario: Backend not reachable
- **WHEN** the week cannot be loaded and the user activates "Try again" after the backend is back
- **THEN** the hint appears first and then the week

#### Scenario: Older answer arrives late
- **GIVEN** the user pages quickly to the week after next
- **WHEN** the answer of the week between arrives last
- **THEN** the week after next stays

#### Scenario: Page becomes visible again
- **GIVEN** another person added a recipe while the calendar was in the background
- **WHEN** the calendar becomes visible
- **THEN** the recipe is shown

#### Scenario: Session has ended
- **WHEN** any calendar request answers `401`
- **THEN** the login page opens, and after login the same week is shown

### Requirement: The calendar layout follows the approved mockups
The calendar, the picker and the toasts SHALL match `docs/design/issue-33-week-calendar/`: seven columns from 1024 px, days below each other under 1024 px. Touch targets SHALL be at least 44 px and text contrast at least 4.5:1. Nothing SHALL scroll sideways from 320 px on. "Add" and remove buttons SHALL name the day, remove buttons also the recipe. Dialogs SHALL keep the focus inside, close with Escape and give the focus back.

#### Scenario: Layout at each width
- **GIVEN** a week with long recipe names and several recipes on one day
- **WHEN** the calendar is opened at 320, 390, 768, 1024 and 1280 px
- **THEN** the days are in one column below 1024 px and in seven from 1024 px, nothing scrolls sideways, and all buttons are at least 44 px

#### Scenario: Keyboard
- **WHEN** the user opens the picker with the keyboard and closes it with Escape
- **THEN** the focus starts in the search field and returns to "Add" of the same day

#### Scenario: Manual acceptance of the calendar against the mockups
- **GIVEN** the application runs locally with recipes, past entries and a deleted recipe
- **WHEN** the calendar, the picker, the recipe page, the date dialog and the delete dialog are used at 390, 768 and 1280 px
- **THEN** pages and states match the mockups in `docs/design/issue-33-week-calendar/`
- Verified manually by the product owner before merge.
