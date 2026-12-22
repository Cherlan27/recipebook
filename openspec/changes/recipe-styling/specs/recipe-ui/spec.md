## MODIFIED Requirements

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

## ADDED Requirements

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
