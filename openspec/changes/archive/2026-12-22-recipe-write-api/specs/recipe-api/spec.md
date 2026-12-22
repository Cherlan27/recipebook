## ADDED Requirements

### Requirement: A recipe can be created
`POST /api/recipes` SHALL store a new recipe from a JSON body and answer `201` with the stored recipe in the format of the detail endpoint. The body SHALL require `nr` and `name`; `effort`, `time_minutes`, `servings`, `kids_favorite`, `ingredients` and `steps` SHALL be optional and default to `null`, `tags` SHALL be optional and default to an empty list. `name` SHALL be stored trimmed.

#### Scenario: Recipe with all fields is created
- **WHEN** a client posts `nr` 12, `name` " Pasta ", `effort` 2, `time_minutes` 25, `servings` 4, `kids_favorite` 7, `ingredients`, `steps` and `tags` `["Quick"]`
- **THEN** the answer is `201` with an `id`, `name` `"Pasta"`, all posted values and `tags` `["Quick"]`
- **AND** `GET /api/recipes/{id}` returns the same recipe

#### Scenario: Recipe with only the required fields is created
- **WHEN** a client posts only `nr` 3 and `name` `"Soup"`
- **THEN** the answer is `201`, all optional fields are `null` and `tags` is `[]`

### Requirement: A recipe can be replaced
`PUT /api/recipes/{id}` SHALL replace all fields of the recipe with the body, with the same rules as for creating, and answer `200` with the stored recipe. Optional fields missing from the body SHALL become `null` and missing `tags` SHALL become an empty list. `updated_at` SHALL change and `created_at` SHALL stay. An unknown `id` SHALL answer `404` and change nothing.

#### Scenario: Recipe is changed
- **GIVEN** a recipe with `nr` 5, `name` `"Pasta"`, `effort` 2 and the tag `"Quick"`
- **WHEN** a client puts `nr` 6, `name` `"Pasta al forno"` and `tags` `["Oven"]`
- **THEN** the answer is `200` with `nr` 6, the new name, `effort` `null` and `tags` `["Oven"]`
- **AND** `created_at` is unchanged

#### Scenario: Unknown recipe is changed
- **WHEN** a client puts a valid body to `/api/recipes/999` and no recipe has `id` 999
- **THEN** the answer is `404`

### Requirement: A recipe can be deleted
`DELETE /api/recipes/{id}` SHALL delete the recipe and its tag links and answer `204` without a body. An unknown `id` SHALL answer `404`.

#### Scenario: Recipe is deleted
- **GIVEN** a recipe with `id` 4
- **WHEN** a client deletes `/api/recipes/4`
- **THEN** the answer is `204`
- **AND** `GET /api/recipes/4` answers `404`

#### Scenario: Unknown recipe is deleted
- **WHEN** a client deletes `/api/recipes/999` and no recipe has `id` 999
- **THEN** the answer is `404`

### Requirement: Invalid input is rejected per field
Create and replace SHALL answer `422` and store nothing when the body is invalid. The answer SHALL name each invalid field with a message a person can read. Invalid means: `nr` missing, not an integer or below 1; `name` missing or empty after trimming; `effort` not 1 to 3; `kids_favorite` not 0 to 10; `time_minutes` or `servings` negative; a tag name that is not a string.

#### Scenario: Several invalid fields
- **WHEN** a client posts `nr` 0, `name` "   ", `effort` 4 and `kids_favorite` 11
- **THEN** the answer is `422` and names `nr`, `name`, `effort` and `kids_favorite`, each with a message
- **AND** no recipe is stored

#### Scenario: Negative numbers
- **WHEN** a client posts a valid recipe with `time_minutes` -5 and `servings` -1
- **THEN** the answer is `422` and names `time_minutes` and `servings`

### Requirement: A duplicate number is a conflict
Create and replace SHALL answer `409` and store nothing when another recipe already has the `nr` of the body. The answer SHALL contain a message and the `id` and `name` of that recipe. Replacing a recipe with its own `nr` SHALL NOT be a conflict.

#### Scenario: Number is taken
- **GIVEN** a recipe with `id` 1, `nr` 12 and `name` `"Pasta"`
- **WHEN** a client posts a new recipe with `nr` 12
- **THEN** the answer is `409` and contains `id` 1 and `name` `"Pasta"`

#### Scenario: Recipe keeps its own number
- **GIVEN** a recipe with `nr` 12
- **WHEN** a client puts the same recipe with `nr` 12 and a new name
- **THEN** the answer is `200`

### Requirement: Tags are assigned by name
On create and replace, the API SHALL trim each tag name, drop empty ones, and treat names that differ only in case as one tag. It SHALL reuse an existing tag with the same name regardless of case, keeping that tag's stored spelling, and create a tag for a new name.

#### Scenario: Existing and new tags
- **GIVEN** a stored tag `"Quick"`
- **WHEN** a client posts a recipe with `tags` `["quick", " Oven ", "", "OVEN"]`
- **THEN** the recipe's `tags` are `["Oven", "Quick"]`
- **AND** there is still exactly one tag whose name is `"Quick"` regardless of case

### Requirement: Unused tags are removed
After a replace or a delete, the API SHALL remove every tag that no recipe carries anymore, in the same transaction. Tags still carried by another recipe SHALL remain.

#### Scenario: Last recipe with a tag is deleted
- **GIVEN** recipe A with the tags `"Soup"` and `"Quick"` and recipe B with the tag `"Soup"`
- **WHEN** recipe A is deleted through the API
- **THEN** the tag `"Quick"` no longer exists
- **AND** the tag `"Soup"` still exists and recipe B still carries it

#### Scenario: Tag is removed from a recipe
- **GIVEN** a recipe with the tag `"Quick"` that no other recipe carries
- **WHEN** the recipe is replaced with `tags` `[]`
- **THEN** the tag `"Quick"` no longer exists
