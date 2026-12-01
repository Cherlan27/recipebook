## MODIFIED Requirements

### Requirement: Overview lists all recipes in API order
The overview SHALL be the start page of the user interface. It SHALL show every recipe returned by the recipe list endpoint, in the returned order (sorted by `nr`), with its `nr`, `name`, `effort`, `time_minutes`, `kids_favorite`, and tags. Empty fields SHALL be hidden.

#### Scenario: Overview shows recipes sorted by number
- **GIVEN** the list endpoint returns recipes with `nr` 3, 7, and 12
- **WHEN** the overview is opened
- **THEN** it shows the three recipes in the order 3, 7, 12, each with its `nr` and `name`
- **AND** it shows the effort, time, kids' favorite rating, and tags of each recipe that has them

### Requirement: Detail view shows all filled fields
The detail view SHALL show `nr`, `name`, `effort`, `time_minutes`, `servings`, `kids_favorite`, tags, ingredients, and steps of the recipe. Fields without a value SHALL be hidden, including their label.

#### Scenario: Detail with all fields
- **GIVEN** the detail endpoint returns a recipe with all fields filled
- **WHEN** its detail view is opened
- **THEN** it shows the `nr`, `name`, effort, time, servings, kids' favorite rating, tags, ingredients, and steps

#### Scenario: Detail with only the required fields
- **GIVEN** the detail endpoint returns a recipe with only `nr` and `name`
- **WHEN** its detail view is opened
- **THEN** it shows the `nr` and `name`
- **AND** it shows no label for effort, time, servings, kids' favorite, tags, ingredients, or steps

#### Scenario: Unknown recipe
- **GIVEN** the detail endpoint answers `404`
- **WHEN** the detail view is opened
- **THEN** it shows a hint that the recipe does not exist and a link back to the overview

## ADDED Requirements

### Requirement: Kids' favorite is shown as a score out of 10
The overview and the detail view SHALL show `kids_favorite` as `<n>/10` with the label "Kids' favorite", for example `Kids' favorite: 7/10`. A rating of 0 SHALL be shown as `0/10`. When `kids_favorite` is `null`, neither the label nor a value SHALL be shown.

#### Scenario: Rated recipe in the overview
- **GIVEN** the list endpoint returns a recipe with `kids_favorite` 7
- **WHEN** the overview is opened
- **THEN** the recipe shows `Kids' favorite: 7/10`

#### Scenario: Rated recipe in the detail view
- **GIVEN** the detail endpoint returns a recipe with `kids_favorite` 7
- **WHEN** its detail view is opened
- **THEN** it shows `Kids' favorite: 7/10`

#### Scenario: Rating of 0
- **GIVEN** the list and detail endpoints return a recipe with `kids_favorite` 0
- **WHEN** the overview and its detail view are opened
- **THEN** both show `Kids' favorite: 0/10`

#### Scenario: Unrated recipe
- **GIVEN** the list and detail endpoints return a recipe with `kids_favorite` `null`
- **WHEN** the overview and its detail view are opened
- **THEN** neither shows the label "Kids' favorite"
