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
The overview and the detail view SHALL match the mockups in `docs/design/issue-18-recipe-styling/` at 390, 768 and 1280 px: cards in 1 column below 640 px, 2 columns from 640 px, 3 columns from 1024 px; ingredients and steps text at least 17 px; touch targets at least 44 px; text contrast at least 4.5:1. The interface SHALL use one light color scheme regardless of the system's dark mode setting.

#### Scenario: Manual acceptance against the mockups
- **GIVEN** the application runs locally with at least six recipes
- **WHEN** the overview, a detail view, and the three hint states are opened at 390, 768 and 1280 px, with the system set to dark mode
- **THEN** they match the mockups in layout, colors, font and sizes, and stay light
- Verified manually by the product owner before merge.
