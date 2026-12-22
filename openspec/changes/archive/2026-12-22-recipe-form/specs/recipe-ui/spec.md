## ADDED Requirements

### Requirement: The overview and the detail view lead to the form
The overview SHALL offer "New recipe", also when no recipe exists yet; it opens an empty form. The detail view SHALL offer "Edit", which opens the form with the recipe's values, and "Delete".

#### Scenario: New recipe from the overview
- **GIVEN** the overview shows recipes, or the empty-database hint
- **WHEN** the user activates "New recipe"
- **THEN** the empty recipe form opens at `/recipes/new`

#### Scenario: Edit from the detail view
- **GIVEN** the detail view of recipe 4
- **WHEN** the user activates "Edit"
- **THEN** the form opens at `/recipes/4/edit` with all stored values of recipe 4 filled in

### Requirement: A recipe is created from the form
The form SHALL send a new recipe with all entered fields and open its detail view after the API stored it. Only the name SHALL be required; every other field MAY stay empty and is then sent as empty. The form SHALL NOT show the recipe number: it SHALL send the largest existing number + 1 (1 when no recipe exists). When the API answers that the number is taken, the form SHALL compute the number again and send once more without telling the user.

#### Scenario: Recipe with only a name
- **GIVEN** recipes with the numbers 1, 2 and 7 exist
- **WHEN** the user enters the name "Lentil soup" and creates the recipe
- **THEN** the API receives `nr` 8, `name` "Lentil soup", empty optional fields and no tags
- **AND** the detail view of the new recipe opens

#### Scenario: Number taken by a parallel save
- **GIVEN** the form computed `nr` 8
- **WHEN** the API answers `409` because another recipe got number 8 meanwhile
- **THEN** the form loads the recipes again and sends the recipe once more with the new largest number + 1
- **AND** the user sees no error when this second request succeeds

### Requirement: A recipe is changed from the form
The edit form SHALL send all fields of the recipe, with its stored number unchanged, and open the detail view after the API stored it.

#### Scenario: Name and tags changed
- **GIVEN** the edit form of recipe 4 with number 12
- **WHEN** the user changes the name and removes a tag and saves
- **THEN** the API receives a full replace of recipe 4 with `nr` 12, the new name and the remaining tags
- **AND** the detail view of recipe 4 opens

### Requirement: The form fields help with valid input
Effort SHALL be chosen from "Not set", "Easy", "Medium" and "Elaborate" (empty, 1, 2, 3). Kids' favorite SHALL be a whole number from 0 to 10 or empty; "+" on an empty field SHALL give 1 and "−" SHALL give 0, and each button SHALL be disabled at its bound. Ingredients and steps SHALL be one text area each, one entry per line, with a live count of the non-empty lines.

#### Scenario: Effort and kids' favorite
- **GIVEN** an empty form
- **WHEN** the user picks "Medium" and presses "+" three times on kids' favorite
- **THEN** effort is 2 and kids' favorite is 3
- **AND** "Not set" sends an empty effort

#### Scenario: Kids' favorite bounds
- **GIVEN** kids' favorite is 10
- **THEN** "+" is disabled and "−" is enabled

#### Scenario: Line count
- **WHEN** the user types three ingredient lines and one empty line
- **THEN** the count reads "3 ingredients"

### Requirement: Tags are picked from existing tags or added
The tag input SHALL show the chosen tags as removable chips. While the user types, it SHALL suggest existing tags that contain the typed text regardless of case, each with the number of recipes that use it, and offer to add the typed text as a new tag. A tag that differs from a chosen one only in case SHALL NOT be added twice.

#### Scenario: Existing tag suggested
- **GIVEN** the tag "family" is used by 4 recipes
- **WHEN** the user types "FA" in the tag input
- **THEN** "family" is suggested with "4 recipes", together with "Add new tag “FA”"

#### Scenario: Chip removed
- **GIVEN** the chips "main" and "pasta"
- **WHEN** the user removes "pasta"
- **THEN** only "main" is sent as tag

### Requirement: Saving cannot be triggered twice
While a save request is open, the submit button SHALL be disabled and show "Saving …".

#### Scenario: Double tap
- **WHEN** the user presses "Create recipe" twice quickly
- **THEN** the API receives exactly one create request

### Requirement: Errors are shown at the field and input is kept
Before sending, the form SHALL reject an empty name. A `422` from the API SHALL be shown under the field it names. In both cases a summary at the top SHALL link to each invalid field and receive focus. When the server does not answer, answers with an error, or answers `409` again after the retry, the form SHALL show a message at the top. In all these cases the form SHALL keep every input.

#### Scenario: Name missing
- **WHEN** the user submits the form with a name of only spaces
- **THEN** no request is sent
- **AND** the name field shows "Enter a name" and the summary links to it

#### Scenario: API rejects a field
- **WHEN** the API answers `422` for the field `time_minutes`
- **THEN** the message appears under "Time" and in the summary
- **AND** all entered values are still in the form

#### Scenario: Server not reachable
- **WHEN** the save request fails because the server does not answer
- **THEN** the form shows "Could not save the recipe" at the top and keeps all input

### Requirement: Deleting asks first
"Delete" in the detail view SHALL open a confirmation that names the recipe. The safe choice "Keep recipe" SHALL have the focus when the confirmation opens. Only "Delete recipe" SHALL delete; afterwards the overview opens.

#### Scenario: Delete confirmed
- **GIVEN** the detail view of "Spaghetti bolognese"
- **WHEN** the user activates "Delete" and then "Delete recipe"
- **THEN** the API receives a delete request for this recipe
- **AND** the overview opens

#### Scenario: Delete cancelled
- **WHEN** the user activates "Delete" and then "Keep recipe"
- **THEN** no delete request is sent and the detail view stays

### Requirement: Leaving with unsaved changes asks first
When the form has changes that are not saved, leaving it through "Cancel", the back link or browser navigation SHALL ask "Discard your changes?" with "Keep editing" (focused) and "Discard changes". Leaving an unchanged form, or after a successful save, SHALL NOT ask.

#### Scenario: Cancel with changes
- **GIVEN** the user changed the name in the edit form
- **WHEN** the user activates "Cancel"
- **THEN** the question appears; "Keep editing" keeps the form with the change, "Discard changes" opens the detail view

#### Scenario: Cancel without changes
- **WHEN** the user activates "Cancel" on an unchanged form
- **THEN** the previous page opens without a question

### Requirement: Saves and deletes are confirmed by a toast
After a save the detail view SHALL show the toast "Recipe saved."; after a delete the overview SHALL show "“<name>” was deleted."

#### Scenario: Toast after delete
- **WHEN** "Lentil soup" is deleted
- **THEN** the overview shows the toast "“Lentil soup” was deleted."

## MODIFIED Requirements

### Requirement: Layout follows the approved mockups
The overview and the detail view SHALL match the mockups in `docs/design/issue-18-recipe-styling/`, and the form, the entry buttons, the dialogs, the error and saving states and the toasts SHALL match the mockups in `docs/design/issue-25-recipe-form/`, at 390, 768 and 1280 px: cards in 1 column below 640 px, 2 columns from 640 px, 3 columns from 1024 px; ingredients and steps text at least 17 px; form inputs at least 16 px and 44 px high; touch targets at least 44 px; text contrast at least 4.5:1. The interface SHALL use one light color scheme regardless of the system's dark mode setting.

#### Scenario: Manual acceptance against the mockups
- **GIVEN** the application runs locally with at least six recipes
- **WHEN** the overview, a detail view, and the three hint states are opened at 390, 768 and 1280 px, with the system set to dark mode
- **THEN** they match the mockups in layout, colors, font and sizes, and stay light
- Verified manually by the product owner before merge.

#### Scenario: Manual acceptance of the form against the mockups
- **GIVEN** the application runs locally
- **WHEN** a recipe is created, edited and deleted at 390, 768 and 1280 px, including a missing name, a stopped backend while saving, and leaving with unsaved changes
- **THEN** the pages, states and dialogs match the mockups in `docs/design/issue-25-recipe-form/`
- Verified manually by the product owner before merge.
