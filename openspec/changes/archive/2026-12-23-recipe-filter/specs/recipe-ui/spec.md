## MODIFIED Requirements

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

### Requirement: Layout follows the approved mockups
The overview and the detail view SHALL match the mockups in `docs/design/issue-18-recipe-styling/`, the form, the entry buttons, the dialogs, the error and saving states and the toasts SHALL match the mockups in `docs/design/issue-25-recipe-form/`, and the search, the filter panel, the active filters and the search states SHALL match the mockups in `docs/design/issue-10-recipe-filter/`, at 390, 768 and 1280 px: cards in 1 column below 640 px, 2 columns from 640 px, 3 columns from 1024 px; ingredients and steps text at least 17 px; form inputs at least 16 px and 44 px high; touch targets at least 44 px; text contrast at least 4.5:1. The interface SHALL use one light color scheme regardless of the system's dark mode setting.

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

#### Scenario: Manual acceptance of search and filters against the mockups
- **GIVEN** the application runs locally with at least seven recipes and more than six tags
- **WHEN** the user searches, opens the filter panel, picks a quick tag and a rare tag, narrows each slider with pointer and keyboard, removes chips, and reaches the no-match state at 390, 768 and 1280 px
- **THEN** the overview, the panel and the states match the mockups in `docs/design/issue-10-recipe-filter/`
- Verified manually by the product owner before merge.

## ADDED Requirements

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
The panel SHALL show the six tags with the most recipes as "Most used" toggle buttons with their recipe count, and below them an "Other tags" search field that suggests, while typing, the other tags containing the text regardless of case, each with its count. A chosen other tag SHALL appear as a removable chip in that field. Tag names and counts SHALL come from the tag list endpoint. The list SHALL show recipes that carry all chosen tags.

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
