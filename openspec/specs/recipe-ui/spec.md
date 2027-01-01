# Recipe UI Specification

## Purpose

Lets the user browse all recipes in an overview, open a single recipe in a detail view, and create, edit and delete recipes in a form, with clear hints when there is nothing to show or the backend cannot be reached.

## Requirements

### Requirement: Overview lists all recipes in API order
The overview SHALL be the start page of the user interface. It SHALL show every recipe in the `items` of the recipe list answer as one card, in the returned order (sorted by `nr`). Each card SHALL show the `nr`, the `name`, three tiles labelled `Time`, `Effort` and `Kids`, and the tags. A tile whose value is `null` SHALL show `–`. A recipe without tags SHALL show no tag area.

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
When the list answer has `total` 0, the overview SHALL show a hint that no recipes exist yet, instead of an empty page. The search field and the "Filters" button SHALL not be shown then.

#### Scenario: Empty-database hint
- **GIVEN** the list endpoint returns `items` `[]` and `total` 0
- **WHEN** the overview is opened
- **THEN** it shows a hint that there are no recipes yet
- **AND** it shows no recipe entries, no search field and no "Filters" button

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
The tag input SHALL show the chosen tags as removable chips. While the user types, it SHALL suggest existing tags that contain the typed text regardless of case, each with the number of recipes that use it, and offer to add the typed text as a new tag. A tag that differs from a chosen one only in case SHALL NOT be added twice. For assistive technology, a suggested tag and a chosen tag SHALL be named by the tag name, and the row for a new tag by its visible text.

#### Scenario: Existing tag suggested
- **GIVEN** the tag "family" is used by 4 recipes
- **WHEN** the user types "FA" in the tag input
- **THEN** "family" is suggested with "4 recipes", together with "Add new tag “FA”"

#### Scenario: Chip removed
- **GIVEN** the chips "main" and "pasta"
- **WHEN** the user removes "pasta"
- **THEN** only "main" is sent as tag

#### Scenario: Names of suggestions and chosen tags in the form
- **GIVEN** the tag "main" exists and "ma" is no tag
- **WHEN** the user types "ma" in the tag input
- **THEN** the options have the accessible names "main" and "Add new tag “ma”"
- **AND** after picking both, the chosen tags have the accessible names "main" and "ma"

#### Scenario: Tags picked and removed by pointer and keyboard
- **WHEN** the user picks an existing tag, adds a new tag and removes one of them, once with the mouse and once with the keyboard only
- **THEN** the remaining chip is the tag that was not removed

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

### Requirement: Recipes are searched by name from the overview
Above the list the overview SHALL show a search field with a clear button whenever recipes exist. The list SHALL be requested again with the search text about 300 ms after the last keystroke. The clear button SHALL empty the field and show the list without search at once.

#### Scenario: Search after typing stops
- **GIVEN** the overview with seven recipes
- **WHEN** the user types "soup" and 300 ms pass without a keystroke
- **THEN** the list is requested once with `q=soup` and shows the returned recipes

#### Scenario: Clear the search
- **GIVEN** the search field contains "soup"
- **WHEN** the user activates the clear button
- **THEN** the field is empty and the list is requested without `q`

### Requirement: Filters are chosen in a panel
The overview SHALL show a "Filters" button with the number of active filters. It SHALL open a panel from the bottom below 640 px and from the right from 640 px. A change in the panel SHALL apply at once. The panel's main button SHALL read "Show N recipes" with the current number of results and SHALL only close the panel. "×", Escape and a tap on the backdrop SHALL close it too; "Clear all" SHALL reset all filters in the panel. The panel SHALL say that a narrowed range leaves out recipes without a value for it.

#### Scenario: Count on the Filters button
- **GIVEN** the tag "main" and the time range 15–60 min are chosen
- **THEN** the "Filters" button shows 2

#### Scenario: Main button closes without changing the result
- **GIVEN** the panel is open and the list shows 3 recipes
- **WHEN** the user activates "Show 3 recipes"
- **THEN** the panel closes and no new request is sent

### Requirement: Tags are filtered by quick picks or search
The panel SHALL show the six tags with the most recipes as "Most used" toggle buttons with their recipe count, and below them an "Other tags" search field that suggests, while typing, the other tags containing the text regardless of case, each with its count. A chosen other tag SHALL appear as a removable chip in that field. For assistive technology, a suggested tag and a chosen tag in that field SHALL be named by the tag name. Tag names and counts SHALL come from the tag list endpoint. The list SHALL show recipes that carry all chosen tags.

#### Scenario: Quick pick
- **GIVEN** the tag list endpoint returns eight tags
- **WHEN** the panel opens
- **THEN** the six with the most recipes are shown as toggle buttons with their counts
- **AND** activating "main" requests the list with `tags=main`

#### Scenario: Rare tag found by search
- **GIVEN** "spicy" is not among the six most used tags
- **WHEN** the user types "sp" in "Other tags" and picks "spicy"
- **THEN** "spicy" appears as a chip in the field and the list is requested with `tags=spicy`
- **AND** the suggestions never contain a tag from "Most used"

#### Scenario: Names of suggestions and chosen tags in the panel
- **GIVEN** "spicy" is not among the six most used tags
- **WHEN** the user types "sp" in "Other tags" and picks "spicy"
- **THEN** the suggestion and the chip both have the accessible name "spicy"

### Requirement: Time, effort and kids' favorite are filtered by ranges
The panel SHALL show one range slider with two thumbs for each of time (stops 0, 15, 30, 45, 60, 90, 120, 120+ min), effort (Easy, Medium, Elaborate) and kids' favorite (0 to 10). Above each slider the current range SHALL stand in words, for example "15–60 min", "Up to 60 min", "From 90 min", "Easy – Medium", "Medium only", "5 or more", and "Any time", "Any effort", "Any rating" for the full range. The full range SHALL send no range parameter; "120+" SHALL send no upper bound. The thumbs SHALL never pass each other: when both sit on one stop, moving toward lower values moves the lower bound and moving toward higher values moves the upper bound. A pointer drag SHALL request the list when the thumb is released; a keyboard change SHALL request it 300 ms after the last key. Each thumb SHALL be a slider for assistive technology with its own label ("Time, from", "Time, to") and its value in words, move one stop per arrow key, and have a hit area of at least 44 px.

#### Scenario: Range text and parameter
- **GIVEN** the time slider is set to 15 and 60
- **THEN** it reads "15–60 min" and the list is requested with `time=15-60`

#### Scenario: Open top stop
- **WHEN** the time slider is set to 90 and 120+
- **THEN** it reads "From 90 min" and the list is requested with `time=90-`

#### Scenario: Full range does not filter
- **WHEN** the effort slider is set back to Easy and Elaborate
- **THEN** it reads "Any effort" and the list is requested without `effort`

#### Scenario: Equal thumbs split by direction
- **GIVEN** both effort thumbs sit on Medium
- **WHEN** the user moves a thumb toward Easy
- **THEN** the range is Easy – Medium
- **AND** moving a thumb from Medium – Medium toward Elaborate gives Medium – Elaborate

### Requirement: Active filters and the result count are shown
While a search or a filter is active, the overview SHALL show each active filter as a removable chip above the list ("main", "15–60 min", "Easy – Medium", "Kids 5–10") with "Clear all", and the count "N of T recipes"; otherwise it SHALL show "T recipes". The count SHALL be announced to screen readers when it changes.

#### Scenario: Chip removed
- **GIVEN** the chips "main" and "15–60 min"
- **WHEN** the user removes "15–60 min"
- **THEN** the list is requested with `tags=main` only

#### Scenario: Count with filters
- **GIVEN** a list answer with three items and `total` 7 for an active filter
- **THEN** the overview shows "3 of 7 recipes" in a polite live region

### Requirement: No match shows a hint
When the list answer has no items but `total` is above 0, the overview SHALL show "No recipes match" with a button "Clear search and filters" that resets the search and all filters.

#### Scenario: No match
- **GIVEN** the filters "fish" and kids' favorite 8–10 match no recipe
- **THEN** the overview shows "No recipes match" and not the empty-database hint
- **AND** "Clear search and filters" shows all recipes again

### Requirement: A running request is shown and only the latest answer counts
While a list request runs, the overview SHALL keep the previous cards visible but dimmed and show "Searching …" as the count. A new request SHALL cancel the running one, and only the answer to the latest request SHALL update the list. A failed request SHALL show the backend-unreachable hint.

#### Scenario: Older answer arrives late
- **GIVEN** a request for `q=so` is running
- **WHEN** the user types "soup", a request for `q=soup` starts and answers first, then the answer for `q=so` arrives
- **THEN** the list shows the answer for `q=soup`

#### Scenario: Loading state
- **GIVEN** a list request has not answered yet
- **THEN** the previous cards are dimmed and the count reads "Searching …"

### Requirement: Search and filters are kept in the address
The search text and the filters SHALL be part of the overview's address, for example `#/?q=soup&tags=main&time=15-60&effort=1-2&kids=5-10`, with one `tags` entry per tag. Opening such an address SHALL restore the search field, the panel and the list. Going to a recipe and back SHALL keep them. Changing a filter SHALL replace the address, not add a history entry. Invalid values in the address SHALL be ignored.

#### Scenario: Address restores the filters
- **WHEN** the user opens `#/?q=soup&tags=main&time=15-60`
- **THEN** the search field shows "soup", "main" is chosen, the time slider reads "15–60 min" and the list is requested with these parameters

#### Scenario: Back from a recipe
- **GIVEN** the overview filtered by "main"
- **WHEN** the user opens a recipe and goes back
- **THEN** the overview is still filtered by "main"

#### Scenario: Invalid address values
- **WHEN** the user opens `#/?time=60-15&effort=x`
- **THEN** the overview shows the list without a time or effort filter

### Requirement: The interface uses the sage color palette
All pages, the header, the panel, the dialogs and the PrimeVue components SHALL use the colors of `docs/design/issue-32-sage-colors/sage.css`; no color of the former orange palette SHALL remain. The primary color SHALL be `#4f6b4a` with `#3d5439` for hover, in the app's own styles and in the PrimeVue components alike. Text contrast SHALL be at least 4.5:1; focus outlines and field borders SHALL have at least 3:1 against their background. Errors and delete actions SHALL stay red and SHALL also carry a text or an icon.

#### Scenario: Preset and style tokens agree
- **GIVEN** the PrimeVue preset and the tokens in `style.css`
- **WHEN** the primary, hover, soft, tint and border colors are compared
- **THEN** each pair has the same value, and the preset has all steps from 50 to 950 of the sage scale
- Verified by Vitest.

#### Scenario: PrimeVue renders the sage primary color
- **WHEN** the overview is open in a browser
- **THEN** the computed `--p-primary-color` is `#4f6b4a`, `--p-primary-hover-color` is `#3d5439` and `--p-focus-ring-color` is `#4f6b4a`
- Verified by a browser check.

#### Scenario: No orange is left
- **WHEN** the overview, the filter panel, a detail view, the recipe form, the delete dialog and the login page are open, and a recipe card is hovered
- **THEN** no element has a text, background, border or outline color of the former orange palette
- Verified by a browser check.

#### Scenario: Text and controls are readable
- **WHEN** a primary button, a tag, a number badge, a selected quick tag and a form field are shown
- **THEN** the text contrast is at least 4.5:1, and the field border has at least 3:1 against the field
- Verified by a browser check.

#### Scenario: The suggestion chosen with the arrow keys is visible
- **GIVEN** the recipe form shows tag suggestions
- **WHEN** the user presses the down arrow key
- **THEN** the chosen suggestion has the background `#e6ede2` and the others do not, and its count has a text contrast of at least 4.5:1
- Verified by a browser check.

#### Scenario: Hover is visible on secondary and text buttons
- **WHEN** the pointer is over "Edit" in a detail view or over "Cancel" in the recipe form
- **THEN** the button has the background `#e6ede2`
- Verified by a browser check.

#### Scenario: A disabled stepper button looks inactive
- **GIVEN** kids' favorite is 10 in the recipe form
- **WHEN** the "More" and "Less" buttons are shown
- **THEN** the disabled "More" button has the light border `#e1e7dc` and the active "Less" button has the field border `#7d8b78`
- Verified by a browser check.

#### Scenario: Errors do not depend on color alone
- **WHEN** the recipe form is saved without a name
- **THEN** the field has a red border (`#b91c1c`) and a message with an icon and a text
- Verified by a browser check.

#### Scenario: Toasts are readable
- **WHEN** a recipe is saved, and when a delete fails
- **THEN** the toast has the background `#0f172a` and white text with a contrast of at least 4.5:1, and its icon has at least 3:1
- Verified by a browser check.

#### Scenario: The browser tab shows the sage icon
- **WHEN** the app is open
- **THEN** the page icon is the approved `favicon.svg` of `docs/design/issue-32-sage-colors/`
- Verified by a browser check of the served file.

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

### Requirement: The overview shows photos on the cards
A card of a recipe with a photo SHALL show the small version on top, over the full width of the card. A card without a photo SHALL show no photo area below 640 px. From 640 px it SHALL show a placeholder of the same height if at least one listed recipe has a photo, and no photo area if none has one. A photo that cannot be loaded SHALL be replaced by the placeholder. Photos SHALL have an empty alternative text, because the name is next to them.

#### Scenario: Recipes with and without a photo
- **GIVEN** the list contains a recipe with a photo and one without
- **WHEN** the overview is opened at 390 px and at 1280 px
- **THEN** the first card shows its photo at both widths
- **AND** the second card has no photo area at 390 px and a placeholder at 1280 px, and the names in one row are aligned

#### Scenario: No recipe has a photo
- **GIVEN** no listed recipe has a photo
- **WHEN** the overview is opened at 1280 px
- **THEN** no card has a photo area

#### Scenario: Photo cannot be loaded on the overview
- **GIVEN** a recipe with a photo whose image request fails
- **WHEN** the overview is opened
- **THEN** its card shows the placeholder instead of a broken image

### Requirement: The recipe page shows the photo
The detail view of a recipe with a photo SHALL show the large version with the alternative text "Photo of <name>", above the title below 640 px and beside it from 640 px. The height SHALL be 140 px below 640 px, 210 px from 640 px and 240 px from 1024 px, for landscape and portrait photos. Without a photo the page SHALL look as before. If the photo cannot be loaded, the area SHALL show "Photo could not be loaded".

#### Scenario: Landscape and portrait photo
- **GIVEN** one recipe with a landscape and one with a portrait photo
- **WHEN** their detail views are opened at 390, 768 and 1280 px
- **THEN** the photo area is 140, 210 and 240 px high for both, filled without distortion

#### Scenario: Recipe without a photo
- **WHEN** the detail view of a recipe without a photo is opened
- **THEN** it shows no photo and no placeholder

#### Scenario: Photo cannot be loaded on the recipe page
- **GIVEN** a recipe with a photo whose image request fails
- **WHEN** its detail view is opened
- **THEN** it shows "Photo could not be loaded" and the rest of the recipe

### Requirement: A photo is chosen in the form
The form SHALL have a section "Photo" with a preview. Without a photo it SHALL offer "Choose photo", with a stored photo "Replace photo" and "Remove photo", with a newly chosen photo "Choose another" and "Undo", and after removing "Keep photo" and "Choose photo". "Undo" and "Keep photo" SHALL return to the stored photo, or to no photo if there is none. Nothing SHALL be sent before the form is saved. A changed photo SHALL count as an unsaved change.

#### Scenario: Photo for a new recipe
- **GIVEN** the user filled the name and chose a photo, which the preview shows
- **WHEN** the user activates "Create recipe"
- **THEN** the recipe is created, then the photo is uploaded, and the detail view shows it

#### Scenario: New photo is undone
- **GIVEN** the edit form of a recipe with a photo, and a newly chosen photo
- **WHEN** the user activates "Undo"
- **THEN** the preview shows the stored photo, and leaving the form asks nothing

#### Scenario: Photo is removed
- **GIVEN** the edit form of a recipe with a photo
- **WHEN** the user activates "Remove photo" and then "Save changes"
- **THEN** the form first says "The photo will be removed when you save", and after saving the recipe has no photo

#### Scenario: Leaving with a chosen photo
- **GIVEN** the user only chose a photo
- **WHEN** the user activates "Cancel"
- **THEN** the question "Discard your changes?" appears, and discarding sends nothing

### Requirement: Unsuitable files are refused in the form
The form SHALL refuse a file above 15 MB and a file that is not a JPEG, PNG or WebP as soon as it is chosen, with the message at the photo, and keep the previous photo. The message SHALL be announced by screen readers and connected to the choose button together with the hint on formats and size. The focus SHALL stay on the choose button.

#### Scenario: File too large
- **GIVEN** a recipe with a photo
- **WHEN** the user chooses a JPEG of 22 MB
- **THEN** the form says "This photo is 22 MB. Choose one up to 15 MB." and still shows the current photo
- **AND** the message has the role `alert`, and the focus is on "Replace photo"

#### Scenario: Wrong file type
- **WHEN** the user chooses a PDF
- **THEN** the form says "This file type does not work. Choose a JPEG, PNG or WebP photo."

#### Scenario: Suitable file after an error
- **GIVEN** the form shows an error at the photo
- **WHEN** the user chooses a suitable photo
- **THEN** the error disappears and the preview shows the photo

### Requirement: A failed photo does not cost the recipe
While the photo is sent, the submit button SHALL be disabled and show "Uploading photo …". If the recipe was saved but the photo was not, the form SHALL stay open with the focused alert "The recipe is saved, but the photo is not" and the reason. It SHALL then offer "Leave without photo", which opens the detail view and asks only if a field other than the photo was changed since. After a failed connection it SHALL offer "Try again"; after a refusal by the server it SHALL drop the file, ask for another one and offer "Save changes". A repeated save SHALL first send changed fields and SHALL never create a second recipe.

#### Scenario: Upload fails and is repeated
- **GIVEN** a new recipe whose photo upload fails because of the connection
- **WHEN** the user activates "Try again" and the upload works
- **THEN** the API received exactly one create request, no replace request and two uploads
- **AND** the detail view shows the photo

#### Scenario: Field is changed before the repeated save
- **GIVEN** the alert after a failed upload
- **WHEN** the user changes the ingredients and activates "Try again"
- **THEN** the recipe is replaced with the new ingredients, then the photo is uploaded

#### Scenario: Server refuses the photo
- **GIVEN** a chosen photo that the server answers with `422`
- **WHEN** the recipe is saved
- **THEN** the alert shows "This photo could not be read. Choose another one.", the preview is back to the stored photo or empty, and there is no "Try again"

#### Scenario: Leave without photo
- **GIVEN** the alert after a failed upload and no other change
- **WHEN** the user activates "Leave without photo"
- **THEN** the detail view of the saved recipe opens without a question

#### Scenario: Session ends before the upload
- **GIVEN** the recipe was created and the upload answers `401`
- **WHEN** the user logs in again in the dialog
- **THEN** the photo is uploaded, and no second recipe is created

### Requirement: The photo layout follows the approved mockups
The photo parts of the overview, the recipe page and the form SHALL match the mockups in `docs/design/issue-4-recipe-photo/` at 390, 768 and 1280 px. No page SHALL scroll sideways from 320 px. The photo buttons SHALL be at least 44 px high, and texts SHALL have a contrast of at least 4.5:1.

#### Scenario: Layout at each width
- **WHEN** the overview, a recipe page and the form with a photo are opened at 320, 390, 768 and 1280 px
- **THEN** nothing scrolls sideways, and the photo buttons are at least 44 px high

#### Scenario: Manual acceptance of the photos
- **GIVEN** the application runs with real photos
- **WHEN** the product owner creates, replaces and removes a photo on a phone, once from the camera and once from the gallery
- **THEN** the pages and states match the mockups, and the photos are the right way up
- Verified manually by the product owner.

### Requirement: The recipe page shows the source
The detail view of a recipe with a source SHALL show "Source" and a link beside the tags. The link text SHALL be the domain without a leading `www.`, and the link SHALL open the stored address in a new tab without giving that page access to the app. Screen readers SHALL get the addition "(opens in a new tab)". Without a source the page SHALL look as before.

#### Scenario: Recipe with a source
- **GIVEN** a recipe with the tags "main" and "pasta" and the source `https://www.example.com/soup?id=7`
- **WHEN** its detail view is opened
- **THEN** it shows the tags, "Source" and the link "example.com" to `https://www.example.com/soup?id=7`
- **AND** the link has `target="_blank"` and `rel="noopener noreferrer"`, and its accessible name is "example.com (opens in a new tab)"

#### Scenario: Shown domain
- **THEN** the shown domain is `example.com` for `HTTPS://WWW.Example.com:8443/Soup`, `käse.example.de` for `https://käse.example.de`, and `192.168.1.5` for `http://192.168.1.5:8080/soup`

#### Scenario: Source without tags
- **GIVEN** a recipe with a source and no tags
- **WHEN** its detail view is opened
- **THEN** it shows the source and no empty tag list

#### Scenario: Recipe without a source
- **WHEN** the detail view of a recipe without a source is opened
- **THEN** it shows no "Source" and no link to another page
- **AND** the distances between tiles, tags and the plan row are the same as without this feature

#### Scenario: Layout of the source at each width
- **GIVEN** recipes with a short domain, with six tags, and with a domain of more than 60 characters
- **WHEN** their detail views are opened at 320, 390, 768 and 1280 px
- **THEN** the page does not scroll sideways, and the link is at least 44 px high
- **AND** a source that fits stands on the line of the tags; otherwise it stands below them and does not overlap them
- **AND** a domain that is wider than the line is cut with "…", and the icon stays visible

### Requirement: The source is entered in the form
The form SHALL have the optional field "Source" below the tags, with the placeholder "e.g. www.example.com/soup" and the hint "Web address of the original recipe. Leave it empty if there is none." It SHALL send the trimmed text, or an empty source when the field is empty. A change of the field SHALL count as an unsaved change.

#### Scenario: Recipe with a source is created
- **WHEN** the user enters a name and `www.example.com/soup` as source and creates the recipe
- **THEN** the API receives `source_url` `"www.example.com/soup"`
- **AND** the detail view links to `https://www.example.com/soup`

#### Scenario: Source is changed and removed
- **GIVEN** the edit form of a recipe with the source `https://www.example.com/soup`
- **THEN** the field shows the full address
- **WHEN** the user clears the field and saves
- **THEN** the API receives an empty source, and the detail view shows no "Source"

#### Scenario: Source is refused
- **GIVEN** the user entered a name, a tag and the source "Omas Kochbuch, Seite 12"
- **WHEN** the user saves and the API answers `422` for `source_url`
- **THEN** the message appears under "Source" and in the summary at the top, whose link leads to the field
- **AND** the field is marked as invalid and connected to the hint and the message
- **AND** all entered values are still in the form

#### Scenario: Leaving with a changed source
- **GIVEN** the user changed only the source
- **WHEN** the user activates "Cancel"
- **THEN** the question "Discard your changes?" appears

### Requirement: The source layout follows the approved mockups
The source in the form and on the recipe page SHALL match the mockups in `docs/design/issue-44-recipe-source-url/` at 390, 768 and 1280 px. Its texts SHALL have a contrast of at least 4.5:1.

#### Scenario: Contrast of the source
- **WHEN** a recipe page with a source and the form are shown
- **THEN** the label "Source", the link and the hint have a contrast of at least 4.5:1

#### Scenario: Manual acceptance of the source
- **GIVEN** the application runs locally
- **WHEN** a recipe gets a source, is opened, and loses the source again at 390, 768 and 1280 px
- **THEN** the pages match the mockups, and the link opens the original in a new tab
- Verified manually by the product owner before merge.

### Requirement: Meal prep is set in the form
The form SHALL have a switch "Meal prep" at the end of the section "Details", below "Effort", with the hint "Turn on if the dish is good to cook ahead." It SHALL be off for a new recipe and show the stored value when a recipe is edited. A change of the switch SHALL count as an unsaved change.

#### Scenario: Recipe for meal prep is created
- **WHEN** the user enters a name, turns the switch on and creates the recipe
- **THEN** the API receives `meal_prep` `true`
- **AND** without touching the switch it receives `false`

#### Scenario: Meal prep is switched off
- **GIVEN** the edit form of a recipe for meal prep
- **THEN** the switch is on
- **WHEN** the user turns it off and saves
- **THEN** the API receives `meal_prep` `false`

#### Scenario: Leaving with a changed switch
- **GIVEN** the user changed only the switch
- **WHEN** the user activates "Cancel"
- **THEN** the question "Discard your changes?" appears

### Requirement: The meal prep switch works for every input
In the form and in the filter panel the control SHALL be a switch for assistive technology with the name "Meal prep" and its hint as description. The space key and a click or tap on the switch, the name or the hint SHALL toggle it. Its hit area SHALL be at least 44 px high, and the keyboard focus SHALL be visible. Its state SHALL be visible without color.

#### Scenario: Name and hint for screen readers
- **WHEN** the form and the filter panel are shown
- **THEN** each has one switch with the accessible name "Meal prep" and its hint as accessible description

#### Scenario: Pointer, touch and keyboard
- **WHEN** the user taps the switch, then its name, then its hint, and then presses the space key while it has the focus
- **THEN** the switch changes its state each time, in the form and in the filter panel
- **AND** the focused switch has a visible outline, and its hit area is at least 44 px high
- Verified by a browser check.

### Requirement: The recipe page marks dishes for meal prep
The detail view of a recipe for meal prep SHALL show the mark "Meal prep" with an icon as the first entry of the tag row. For other recipes the page SHALL look as before.

#### Scenario: Recipe for meal prep
- **GIVEN** a recipe for meal prep with the tags "main" and "pasta"
- **WHEN** its detail view is opened
- **THEN** the tag row shows "Meal prep", "main" and "pasta" in this order

#### Scenario: Mark without tags and source
- **GIVEN** a recipe for meal prep without tags and without a source
- **WHEN** its detail view is opened
- **THEN** it shows the mark, no tag and no source

#### Scenario: Recipe not for meal prep
- **WHEN** the detail view of a recipe that is not for meal prep is opened
- **THEN** it shows no "Meal prep"
- **AND** with neither tags nor a source there is no empty tag row

#### Scenario: Layout of the mark at each width
- **GIVEN** a recipe for meal prep with six tags and a source
- **WHEN** its detail view is opened at 320, 390, 768 and 1280 px
- **THEN** the page does not scroll sideways, and the mark stands at the start of the first line of the tags
- **AND** the distance between tiles and tag row is the same as for a recipe that is not for meal prep
- Verified by a browser check.

### Requirement: Meal prep is filtered by a switch
The filter panel SHALL show the switch "Meal prep" between the tags and the time, with the hint "Show only recipes to cook ahead." Turned on, it SHALL at once show only recipes for meal prep; turned off, it SHALL not filter. It SHALL count as one active filter and SHALL appear as a removable chip "Meal prep" after the tag chips. The address SHALL carry it as `meal_prep=true`; other values in the address SHALL be ignored. "Clear all" and "Clear search and filters" SHALL turn it off.

#### Scenario: Switch filters at once
- **WHEN** the user turns the switch on in the panel
- **THEN** the list is requested with `meal_prep=true`, the address contains `meal_prep=true`, and the "Filters" button shows 1
- **WHEN** the user turns it off
- **THEN** the list is requested without `meal_prep`, and the address does not contain it

#### Scenario: Address restores the switch
- **WHEN** the user opens `#/?tags=main&meal_prep=true&time=15-60`
- **THEN** the switch in the panel is on, the chips are "main", "Meal prep" and "15–60 min" in this order, and the "Filters" button shows 3

#### Scenario: Meal prep chip removed
- **GIVEN** the filters "main" and "Meal prep"
- **WHEN** the user removes the chip "Meal prep"
- **THEN** the list is requested with `tags=main` only, and the switch in the panel is off

#### Scenario: Clear all resets the switch
- **GIVEN** the filter "Meal prep" is active
- **WHEN** the user activates "Clear all" in the panel, "Clear all" beside the chips, or "Clear search and filters"
- **THEN** the switch is off, and the list is requested without `meal_prep`

#### Scenario: Invalid meal prep value in the address
- **WHEN** the user opens `#/?meal_prep=yes` or `#/?meal_prep=false`
- **THEN** the overview shows all recipes and no chip

### Requirement: The meal prep layout follows the approved mockups
The switch and the mark SHALL match the mockups in `docs/design/issue-50-meal-prep/` at 390, 768 and 1280 px. In the form the switch SHALL stand left of its name. In the filter panel the name SHALL start at the left edge of the other group names, and the switch SHALL end at the right edge of their values. The cards of the overview SHALL NOT show meal prep.

#### Scenario: Place of the switch in the panel
- **WHEN** the filter panel is opened at 320, 390 and 1280 px
- **THEN** the panel does not scroll sideways, the left edges of "Meal prep" and "Time" are equal, and the right edges of the switch and the value of "Time" are equal
- **AND** at 360×640 px the switch is visible without scrolling the panel
- Verified by a browser check.

#### Scenario: Contrast of the switch and the mark
- **WHEN** the form, the filter panel and the page of a recipe for meal prep are shown
- **THEN** the mark, the name and the hint of the switch have a contrast of at least 4.5:1
- **AND** the switch has at least 3:1 against its background, on and off
- Verified by a browser check.

#### Scenario: Cards stay as they are
- **GIVEN** the list answer contains a recipe with `meal_prep` `true`
- **THEN** its card does not show "Meal prep"

#### Scenario: Manual acceptance of meal prep
- **GIVEN** the application runs locally
- **WHEN** a recipe is marked for meal prep, opened, found with the filter and changed back at 390, 768 and 1280 px
- **THEN** the pages match the mockups
- Verified manually by the product owner before merge.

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
