## ADDED Requirements

### Requirement: Recipe answers say whether a dish suits meal prep
Every entry of the list answer and every answer in the format of the detail endpoint SHALL contain `meal_prep` as `true` or `false`. Creating and replacing a recipe SHALL accept `meal_prep`; when it is missing, it SHALL be stored as `false`. Any value other than JSON `true` or `false` SHALL be rejected with `422` that names `meal_prep`, and nothing SHALL be stored.

#### Scenario: Recipe for meal prep is created
- **WHEN** a client posts a valid recipe with `meal_prep` `true`
- **THEN** the answer is `201` with `meal_prep` `true`
- **AND** the detail and the entry in the list have `meal_prep` `true`

#### Scenario: Meal prep is switched off by a replace
- **GIVEN** two recipes with `meal_prep` `true`
- **WHEN** a client replaces one with `meal_prep` `false` and the other without `meal_prep`
- **THEN** both answers are `200` with `meal_prep` `false`

#### Scenario: Other values are rejected
- **WHEN** a client posts a valid recipe with `meal_prep` `"yes"`, `"true"`, `1` or `null`
- **THEN** the answer is `422` and names only `meal_prep`
- **AND** no recipe is stored

### Requirement: The recipe list can be filtered by meal prep
`GET /api/recipes` SHALL accept `meal_prep=true` and then return only recipes that suit meal prep. Without the parameter it SHALL not filter by meal prep. The filter SHALL combine with search, tags and ranges with AND. Any other value SHALL answer `422` and name `meal_prep`.

#### Scenario: Only recipes for meal prep
- **GIVEN** three recipes, two of them with `meal_prep` `true`
- **WHEN** a client requests `GET /api/recipes?meal_prep=true`
- **THEN** `items` contains only these two and `total` is 3
- **AND** without the parameter `items` contains all three

#### Scenario: Meal prep combines with the other filters
- **GIVEN** recipe A `"Pasta bake"` for meal prep with tag `"main"` and 45 minutes, and for each of name, tag, time and meal prep one recipe that differs from A only there
- **WHEN** a client requests `GET /api/recipes?q=pasta&tags=main&time=0-60&meal_prep=true`
- **THEN** `items` contains only recipe A

#### Scenario: Other filter values are rejected
- **WHEN** a client requests `GET /api/recipes` with `meal_prep=false`, `meal_prep=1` or `meal_prep=`
- **THEN** the answer is `422` and names `meal_prep`

## MODIFIED Requirements

### Requirement: A recipe can be created
`POST /api/recipes` SHALL store a new recipe from a JSON body and answer `201` with the stored recipe in the format of the detail endpoint. The body SHALL require `nr` and `name`; `effort`, `time_minutes`, `servings`, `kids_favorite`, `ingredients` and `steps` SHALL be optional and default to `null`, `tags` SHALL be optional and default to an empty list, `meal_prep` SHALL be optional and default to `false`. `name` SHALL be stored trimmed.

#### Scenario: Recipe with all fields is created
- **WHEN** a client posts `nr` 12, `name` " Pasta ", `effort` 2, `time_minutes` 25, `servings` 4, `kids_favorite` 7, `ingredients`, `steps` and `tags` `["Quick"]`
- **THEN** the answer is `201` with an `id`, `name` `"Pasta"`, all posted values and `tags` `["Quick"]`
- **AND** `GET /api/recipes/{id}` returns the same recipe

#### Scenario: Recipe with only the required fields is created
- **WHEN** a client posts only `nr` 3 and `name` `"Soup"`
- **THEN** the answer is `201`, `tags` is `[]`, `meal_prep` is `false` and all other optional fields are `null`
