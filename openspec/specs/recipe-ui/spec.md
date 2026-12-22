# Recipe UI Specification

## Purpose

Lets the user browse all recipes in an overview, open a single recipe in a detail view, and create, edit and delete recipes in a form, with clear hints when there is nothing to show or the backend cannot be reached.

## Requirements

### Requirement: Overview lists all recipes in API order
The overview SHALL be the start page of the user interface. It SHALL show every recipe returned by the recipe list endpoint as one card, in the returned order (sorted by `nr`). Each card SHALL show the `nr`, the `name`, three tiles labelled `Time`, `Effort` and `Kids`, and the tags. A tile whose value is `null` SHALL show `–`. A recipe without tags SHALL show no tag area.

#### Scenario: Overview shows recipes sorted by number
- **GIVEN** the list endpoint returns recipes with `nr` 3, 7, and 12
- **WHEN** the overview is opened
- **THEN** it shows three cards in the order 3, 7, 12, each with its `nr` and `name`
- **AND** each card shows the tiles `Time`, `Effort` and `Kids` and the recipe's tags

#### Scenario: Card of a recipe with only the required fields
- **GIVEN** the list endpoint returns a recipe with only `nr` and `name`
- **WHEN** the overview is opened
- **THEN** its card shows `–` in the tiles `Time`, `Effort` and `Kids`
- **AND** it shows no tags

### Requirement: A click on a recipe opens its detail view
Each recipe in the overview SHALL link to its detail view. The address of the detail view SHALL contain the recipe `id`, not its `nr`, so that it survives a later change of `nr`. Opening that address directly SHALL show the same detail view.

#### Scenario: Recipe is opened from the overview
- **GIVEN** the overview shows a recipe with `id` 5 and `nr` 12
- **WHEN** the user clicks the recipe
- **THEN** the detail view of the recipe with `id` 5 is shown
- **AND** the address contains `5` as the recipe identifier

### Requirement: Detail view shows all filled fields
The detail view SHALL show the `nr`, the `name`, four tiles labelled `Time`, `Effort`, `Serves` and `Kids`, the tags, the ingredients, and the steps of the recipe. A tile whose value is `null` SHALL show `–`. Tags, ingredients and steps without a value SHALL be hidden, including their heading or tab.

#### Scenario: Detail with all fields
- **GIVEN** the detail endpoint returns a recipe with all fields filled
- **WHEN** its detail view is opened
- **THEN** it shows the `nr`, `name`, the tiles `Time`, `Effort`, `Serves` and `Kids` with their values, the tags, the ingredients, and the steps

#### Scenario: Detail with only the required fields
- **GIVEN** the detail endpoint returns a recipe with only `nr` and `name`
- **WHEN** its detail view is opened
- **THEN** it shows the `nr` and `name` and `–` in all four tiles
- **AND** it shows no tags, no ingredients and no steps, and no heading or tab for them

#### Scenario: Unknown recipe
- **GIVEN** the detail endpoint answers `404`
- **WHEN** the detail view is opened
- **THEN** it shows a hint that the recipe does not exist and a link back to the overview

### Requirement: Ingredients and steps are shown line by line
The detail view SHALL show the ingredients as a bulleted list and the steps as a numbered list, with one entry per line of the stored free text. Lines that are empty or contain only whitespace SHALL NOT produce an entry. Both `\n` and `\r\n` SHALL count as line breaks.

#### Scenario: Line-wise ingredients and steps
- **GIVEN** a recipe with `ingredients` `"200 g Pasta\n\n1 Onion\n"` and `steps` `"Boil water\r\n  \r\nCook pasta"`
- **WHEN** its detail view is opened
- **THEN** the ingredients are a bulleted list with the entries `200 g Pasta` and `1 Onion`
- **AND** the steps are a numbered list with the entries `Boil water` and `Cook pasta`

### Requirement: Empty database shows a hint
When the list endpoint returns no recipes, the overview SHALL show a hint that no recipes exist yet, instead of an empty page.

#### Scenario: Empty-database hint
- **GIVEN** the list endpoint returns an empty array
- **WHEN** the overview is opened
- **THEN** it shows a hint that there are no recipes yet
- **AND** it shows no recipe entries

#### Scenario: Empty state on the Raspberry Pi
- **GIVEN** the application is deployed on the Raspberry Pi with an empty database
- **WHEN** the overview is opened from another device in the home network
- **THEN** it shows the empty-database hint
- **AND** this is verified manually as part of the deployment check

### Requirement: Unreachable backend shows a hint
When a request to the backend fails because of a network error or a server error (status `5xx`), the overview and the detail view SHALL show a short hint that the backend is not reachable, instead of an empty page or the empty-database hint. On the overview the hint SHALL have a "Try again" button that requests the recipe list again and shows the result.

#### Scenario: Backend-unreachable hint on the overview
- **GIVEN** the request to the list endpoint fails with a network error
- **WHEN** the overview is opened
- **THEN** it shows a hint that the backend is not reachable and a "Try again" button
- **AND** it does not show the empty-database hint

#### Scenario: Try again after the backend is back
- **GIVEN** the overview shows the backend-unreachable hint
- **AND** the list endpoint now returns one recipe
- **WHEN** the user clicks "Try again"
- **THEN** the hint disappears and the overview shows the recipe's card

#### Scenario: Backend-unreachable hint on the detail view
- **GIVEN** the request to the detail endpoint answers with status `500`
- **WHEN** the detail view is opened
- **THEN** it shows a hint that the backend is not reachable

### Requirement: Kids' favorite is shown as a score out of 10
The overview and the detail view SHALL show `kids_favorite` as `<n>/10` in the tile labelled `Kids`. A rating of 0 SHALL be shown as `0/10`. When `kids_favorite` is `null`, the tile SHALL show `–`.

#### Scenario: Rated recipe in the overview
- **GIVEN** the list endpoint returns a recipe with `kids_favorite` 7
- **WHEN** the overview is opened
- **THEN** the recipe's `Kids` tile shows `7/10`

#### Scenario: Rated recipe in the detail view
- **GIVEN** the detail endpoint returns a recipe with `kids_favorite` 7
- **WHEN** its detail view is opened
- **THEN** the `Kids` tile shows `7/10`

#### Scenario: Rating of 0
- **GIVEN** the list and detail endpoints return a recipe with `kids_favorite` 0
- **WHEN** the overview and its detail view are opened
- **THEN** both show `0/10` in the `Kids` tile

#### Scenario: Unrated recipe
- **GIVEN** the list and detail endpoints return a recipe with `kids_favorite` `null`
- **WHEN** the overview and its detail view are opened
- **THEN** both show `–` in the `Kids` tile and no `/10` value

### Requirement: Effort is shown as a word
The overview and the detail view SHALL show `effort` 1 as `Easy`, 2 as `Medium` and 3 as `Elaborate` in the `Effort` tile, and `–` when `effort` is `null`.

#### Scenario: Effort values
- **GIVEN** recipes with `effort` 1, 2, 3 and `null`
- **WHEN** the overview is opened
- **THEN** their `Effort` tiles show `Easy`, `Medium`, `Elaborate` and `–`

### Requirement: Ingredients and steps are tabs on narrow screens
Below a window width of 1024 px, the detail view SHALL show ingredients and steps as two tabs labelled `Ingredients (<count>)` and `Steps (<count>)`, with ingredients selected first. The tabs SHALL be operable with mouse, touch and the arrow keys. From 1024 px, both SHALL be shown side by side with their headings, without tabs. When only one of them has entries, it SHALL be shown without tabs at any width.

#### Scenario: Switching to the steps on a phone
- **GIVEN** a window width of 390 px and a recipe with 2 ingredients and 3 steps
- **WHEN** its detail view is opened
- **THEN** the tabs `Ingredients (2)` and `Steps (3)` are shown and the ingredients are visible
- **AND WHEN** the user selects `Steps (3)`
- **THEN** the steps are visible and the ingredients are not

#### Scenario: Side by side on a desktop
- **GIVEN** a window width of 1280 px and a recipe with ingredients and steps
- **WHEN** its detail view is opened
- **THEN** no tabs are shown and the headings `Ingredients` and `Steps` are both visible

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
