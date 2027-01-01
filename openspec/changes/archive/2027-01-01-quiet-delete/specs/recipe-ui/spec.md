## ADDED Requirements

### Requirement: Rare actions are in a menu
Beside "Edit" the detail view SHALL show a button "⋯" with the accessible name "More actions" that opens and closes a menu. "Delete recipe" SHALL be its only entry and SHALL have an icon and a text. When the menu opens, the focus SHALL be on the entry. Escape, Tab, a second press on "⋯" and a press outside SHALL close the menu without opening the confirmation. While the menu is open, "⋯" SHALL have the background `#e6ede2` and say that it is expanded.

#### Scenario: Open the menu
- **WHEN** the user activates "⋯" by mouse, touch or keyboard
- **THEN** the menu shows "Delete recipe" with the focus on it, and "⋯" has the background `#e6ede2` and is announced as expanded
- **AND** Enter opens the confirmation

#### Scenario: Close the menu by keyboard
- **GIVEN** the menu is open
- **WHEN** the user presses Escape, or Tab
- **THEN** the menu is closed; after Escape the focus is on "⋯", after Tab on the next element of the page after "⋯"

#### Scenario: Close the menu by mouse or touch
- **GIVEN** the menu is open
- **WHEN** the user presses "⋯" again, or a place outside the menu that is plain text
- **THEN** the menu is closed and no confirmation opens

#### Scenario: Menu entry is readable
- **WHEN** the menu is open, and when the pointer is over the entry
- **THEN** the text contrast of the entry is at least 4.5:1
- Verified by a browser check.

## MODIFIED Requirements

### Requirement: Layout follows the approved mockups
The overview and the detail view SHALL match the mockups in `docs/design/issue-18-recipe-styling/`, the form, the entry buttons, the dialogs, the error and saving states and the toasts SHALL match the mockups in `docs/design/issue-25-recipe-form/`, the search, the filter panel, the active filters and the search states SHALL match the mockups in `docs/design/issue-10-recipe-filter/`, and "Edit", "⋯" and its menu in the detail view SHALL match the mockups in `docs/design/issue-54-quiet-delete/`, at 390, 768 and 1280 px: cards in 1 column below 640 px, 2 columns from 640 px, 3 columns from 1024 px; ingredients and steps text at least 17 px; form inputs at least 16 px and 44 px high; touch targets at least 44 px; text contrast at least 4.5:1. Where the mockups differ in color, the colors of `docs/design/issue-32-sage-colors/` SHALL apply. The interface SHALL use one light color scheme regardless of the system's dark mode setting.

#### Scenario: Manual acceptance against the mockups
- **GIVEN** the application runs locally with at least six recipes
- **WHEN** the overview, a detail view, and the three hint states are opened at 390, 768 and 1280 px, with the system set to dark mode
- **THEN** they match the mockups in layout, font and sizes and `docs/design/issue-32-sage-colors/` in colors, and stay light
- Verified manually by the product owner before merge.

#### Scenario: Manual acceptance of the form against the mockups
- **GIVEN** the application runs locally
- **WHEN** a recipe is created, edited and deleted at 390, 768 and 1280 px, including a missing name, a stopped backend while saving, and leaving with unsaved changes
- **THEN** the pages, states and dialogs match the mockups in `docs/design/issue-25-recipe-form/`
- Verified manually by the product owner before merge.

#### Scenario: Manual acceptance of search and filters against the mockups
- **GIVEN** the application runs locally with at least seven recipes and more than six tags
- **WHEN** the user searches, opens the filter panel, picks a quick tag and a rare tag, narrows each slider with pointer and keyboard, removes chips, and reaches the no-match state at 390, 768 and 1280 px
- **THEN** the overview, the panel and the states match the mockups in `docs/design/issue-10-recipe-filter/`
- Verified manually by the product owner before merge.

#### Scenario: Layout of the recipe menu
- **WHEN** the detail view is open at 320, 390, 768 and 1280 px, with the menu closed and open
- **THEN** "Edit" has its natural width and stands with "⋯" at the right edge, 8 px apart
- **AND** "Edit", "⋯" and the entry "Delete recipe" are at least 44 px high, "⋯" is 44 px wide, the menu is inside the window, and the page does not scroll sideways
- Verified by a browser check.

#### Scenario: Manual acceptance of the recipe menu
- **GIVEN** the application runs locally
- **WHEN** a recipe is kept and then deleted through the menu at 390 and 1280 px
- **THEN** the page, the open menu and the confirmation match the mockups in `docs/design/issue-54-quiet-delete/`
- Verified manually by the product owner before merge.

### Requirement: The overview and the detail view lead to the form
The overview SHALL offer "New recipe", also when no recipe exists yet; it opens an empty form. The detail view SHALL offer "Edit", which opens the form with the recipe's values.

#### Scenario: New recipe from the overview
- **GIVEN** the overview shows recipes, or the empty-database hint
- **WHEN** the user activates "New recipe"
- **THEN** the empty recipe form opens at `/recipes/new`

#### Scenario: Edit from the detail view
- **GIVEN** the detail view of recipe 4
- **WHEN** the user activates "Edit"
- **THEN** the form opens at `/recipes/4/edit` with all stored values of recipe 4 filled in

### Requirement: Deleting asks first
"Delete recipe" in the menu "⋯" of the detail view SHALL open a confirmation that names the recipe; the detail view SHALL have no other way to delete. The safe choice "Keep recipe" SHALL have the focus when the confirmation opens. Only "Delete recipe" in the confirmation SHALL delete; afterwards the overview opens. After "Keep recipe", after Escape and after a failed delete the detail view SHALL stay and the focus SHALL be on "⋯", no matter if the menu was used by mouse, touch or keyboard. If the recipe is planned for today or later, the confirmation SHALL name the first two of these days, then the number of further days, and SHALL say that the calendar keeps the name. Past days SHALL NOT be mentioned.

#### Scenario: Delete confirmed
- **GIVEN** the detail view of "Spaghetti bolognese"
- **WHEN** the user activates "⋯", "Delete recipe" in the menu and "Delete recipe" in the confirmation
- **THEN** the API receives a delete request for this recipe
- **AND** the overview opens

#### Scenario: Delete cancelled
- **WHEN** the user activates "⋯", "Delete recipe" and then "Keep recipe"
- **THEN** no delete request is sent and the detail view stays

#### Scenario: Recipe is still planned
- **GIVEN** today is 23 December 2026 and the recipe is planned for 3, 23 and 29 December and three later days
- **WHEN** the user activates "⋯" and then "Delete recipe"
- **THEN** the confirmation says "It is still planned for today, Tue 29 Dec and 3 more days." and that the calendar keeps its name

#### Scenario: Recipe is not planned any more
- **GIVEN** the recipe is planned only for past days, or its days could not be loaded
- **WHEN** the user activates "⋯" and then "Delete recipe"
- **THEN** the confirmation does not mention the calendar

#### Scenario: Focus after the confirmation
- **GIVEN** the user opened the confirmation through the menu, once by mouse, once by touch and once by keyboard
- **WHEN** the user activates "Keep recipe", or presses Escape, or confirms and the delete fails
- **THEN** the detail view stays and the focus is on "⋯"
- Verified by a browser check for each of the nine cases.
