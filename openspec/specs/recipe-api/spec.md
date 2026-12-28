# Recipe API Specification

## Purpose

HTTP endpoints that return, create, change and delete recipes as JSON, so that the user interface can show an overview and a single recipe and maintain the recipe book.

## Requirements

### Requirement: Recipe list endpoint returns all recipes sorted by number
`GET /api/recipes` SHALL return `200` with a JSON object with the keys `items` and `total`. `items` SHALL be an array of the stored recipes that match the given filters (all recipes without filters), sorted by `nr` in ascending order, without pagination. `total` SHALL be the number of all stored recipes, regardless of filters. Each entry in `items` SHALL contain `id`, `nr`, `name`, `effort`, `time_minutes`, `kids_favorite`, and `tags`, and SHALL NOT contain `kid_friendly`. `kids_favorite` SHALL be an integer from 0 to 10. `tags` SHALL be an array of tag names sorted by name. Empty fields SHALL be `null`.

#### Scenario: List is sorted by number
- **GIVEN** stored recipes with `nr` 12, 3, and 7, stored in that order
- **WHEN** a client requests `GET /api/recipes`
- **THEN** the response is `200`
- **AND** `items` contains the three recipes in the order `nr` 3, 7, 12 and `total` is 3

#### Scenario: List entries carry the overview fields
- **GIVEN** a stored recipe with all fields filled and the tags `"Quick"` and `"Pasta"`
- **WHEN** a client requests `GET /api/recipes`
- **THEN** its entry contains `id`, `nr`, `name`, `effort`, `time_minutes`, `kids_favorite` with the stored values
- **AND** `tags` is `["Pasta", "Quick"]`
- **AND** it has no `kid_friendly` key

#### Scenario: List entry with a rating of 0
- **GIVEN** a stored recipe with `kids_favorite` 0
- **WHEN** a client requests `GET /api/recipes`
- **THEN** its `kids_favorite` is `0`, not `null`

#### Scenario: List entry of a recipe with only the required fields
- **GIVEN** a stored recipe with only `nr` and `name`
- **WHEN** a client requests `GET /api/recipes`
- **THEN** its `effort`, `time_minutes`, and `kids_favorite` are `null`
- **AND** `tags` is an empty array

#### Scenario: Empty database
- **GIVEN** no stored recipes
- **WHEN** a client requests `GET /api/recipes`
- **THEN** the response is `200` with `items` `[]` and `total` 0

#### Scenario: Total counts all recipes while filtering
- **GIVEN** seven stored recipes, three of them with the tag `"main"`
- **WHEN** a client requests `GET /api/recipes?tags=main`
- **THEN** `items` contains the three recipes and `total` is 7

### Requirement: Recipe detail endpoint returns one recipe with all fields
`GET /api/recipes/{id}` SHALL return `200` with the recipe whose `id` matches. The response SHALL contain `id`, `nr`, `name`, `effort`, `time_minutes`, `servings`, `kids_favorite`, `ingredients`, `steps`, `tags` (tag names sorted by name), `created_at`, and `updated_at`, and SHALL NOT contain `kid_friendly`. `ingredients` and `steps` SHALL be returned as the stored free text with its line breaks. Empty fields SHALL be `null`.

#### Scenario: Detail with all fields
- **GIVEN** a stored recipe with all fields filled, multi-line `ingredients` and `steps`, and two tags
- **WHEN** a client requests `GET /api/recipes/{id}` with its `id`
- **THEN** the response is `200`
- **AND** every field has the stored value, `ingredients` and `steps` keep their line breaks
- **AND** `tags` contains both tag names
- **AND** it has no `kid_friendly` key

#### Scenario: Unknown id
- **GIVEN** no stored recipe with `id` 999
- **WHEN** a client requests `GET /api/recipes/999`
- **THEN** the response is `404`

### Requirement: A recipe can be created
`POST /api/recipes` SHALL store a new recipe from a JSON body and answer `201` with the stored recipe in the format of the detail endpoint. The body SHALL require `nr` and `name`; `effort`, `time_minutes`, `servings`, `kids_favorite`, `ingredients` and `steps` SHALL be optional and default to `null`, `tags` SHALL be optional and default to an empty list, `meal_prep` SHALL be optional and default to `false`. `name` SHALL be stored trimmed.

#### Scenario: Recipe with all fields is created
- **WHEN** a client posts `nr` 12, `name` " Pasta ", `effort` 2, `time_minutes` 25, `servings` 4, `kids_favorite` 7, `ingredients`, `steps` and `tags` `["Quick"]`
- **THEN** the answer is `201` with an `id`, `name` `"Pasta"`, all posted values and `tags` `["Quick"]`
- **AND** `GET /api/recipes/{id}` returns the same recipe

#### Scenario: Recipe with only the required fields is created
- **WHEN** a client posts only `nr` 3 and `name` `"Soup"`
- **THEN** the answer is `201`, `tags` is `[]`, `meal_prep` is `false` and all other optional fields are `null`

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

### Requirement: The recipe list can be searched by name
`GET /api/recipes?q=<text>` SHALL split the text at whitespace into words and return only recipes whose name contains every word, in any order and also inside a longer word. The match SHALL ignore case, also for non-ASCII letters, and SHALL compare both sides after Unicode NFC normalization and case folding (so `ß` matches `ss`). A text without any word (empty or only whitespace) SHALL not filter. `%` and `_` in the text SHALL match only themselves.

#### Scenario: Search ignores case for umlauts
- **GIVEN** recipes named `"Käsespätzle"` and `"Lentil soup"`
- **WHEN** a client requests `GET /api/recipes?q=KÄSE`
- **THEN** `items` contains only `"Käsespätzle"`

#### Scenario: Words match in any order
- **GIVEN** recipes named `"Linsen Suppe"`, `"Linsensalat"` and `"Tomatensuppe"`
- **WHEN** a client requests `GET /api/recipes?q=suppe%20%20linsen`
- **THEN** `items` contains only `"Linsen Suppe"`

#### Scenario: Decomposed input matches
- **GIVEN** a recipe named `"Käsespätzle"` stored in composed form
- **WHEN** a client searches with `q` set to `"ka\u0308se"` (decomposed `ä`)
- **THEN** `items` contains `"Käsespätzle"`

#### Scenario: Wildcards are literal
- **GIVEN** recipes named `"100% rye bread"` and `"Rye bread"`
- **WHEN** a client requests `GET /api/recipes?q=%25` (the text `%`)
- **THEN** `items` contains only `"100% rye bread"`

#### Scenario: Blank search does not filter
- **GIVEN** three stored recipes
- **WHEN** a client requests `GET /api/recipes?q=%20%20`
- **THEN** `items` contains all three recipes

### Requirement: The recipe list can be filtered by tags
`GET /api/recipes` SHALL accept the parameter `tags` any number of times. A recipe SHALL match only when it carries every given tag. Tag names SHALL be compared like stored tags: trimmed, NFC-normalized and regardless of case. An unknown tag SHALL match no recipe.

#### Scenario: All chosen tags are required
- **GIVEN** recipe A with tags `"main"` and `"pasta"` and recipe B with tag `"main"`
- **WHEN** a client requests `GET /api/recipes?tags=main&tags=pasta`
- **THEN** `items` contains only recipe A

#### Scenario: Tag case does not matter
- **GIVEN** a recipe with the tag `"Pasta"`
- **WHEN** a client requests `GET /api/recipes?tags=%20pasta%20`
- **THEN** `items` contains the recipe

#### Scenario: Unknown tag
- **WHEN** a client requests `GET /api/recipes?tags=nothing`
- **THEN** `items` is empty and `total` is the number of all recipes

### Requirement: The recipe list can be filtered by ranges
`GET /api/recipes` SHALL accept the parameters `time` (minutes), `effort` (1 to 3) and `kids` (0 to 10), each as `lower-upper` with both bounds included. The upper bound MAY be empty, which means no upper bound (`time=90-`). A recipe SHALL match a given range only when its field has a value inside it; a recipe without a value for that field SHALL NOT match. A range parameter that is not given SHALL not filter, so recipes without a value stay in the list. Search, tags and ranges SHALL combine with AND.

#### Scenario: Time range
- **GIVEN** recipes with `time_minutes` 10, 30, 75 and one without time
- **WHEN** a client requests `GET /api/recipes?time=15-60`
- **THEN** `items` contains only the recipe with 30 minutes

#### Scenario: Open upper bound
- **GIVEN** recipes with `time_minutes` 60, 90 and 240
- **WHEN** a client requests `GET /api/recipes?time=90-`
- **THEN** `items` contains the recipes with 90 and 240 minutes

#### Scenario: Effort and kids' favorite ranges
- **GIVEN** recipes with (`effort`, `kids_favorite`) (1, 9), (2, 5), (3, 8) and (`null`, 9)
- **WHEN** a client requests `GET /api/recipes?effort=1-2&kids=8-10`
- **THEN** `items` contains only the recipe with (1, 9)

#### Scenario: Without a range, empty values stay
- **GIVEN** a recipe without time, effort and kids' favorite
- **WHEN** a client requests `GET /api/recipes` without range parameters
- **THEN** `items` contains the recipe

#### Scenario: Filters combine
- **GIVEN** recipe A `"Pasta bake"` with tag `"main"` and 45 minutes, recipe B `"Pasta salad"` with tag `"main"` and 90 minutes, recipe C `"Soup"` with tag `"main"` and 30 minutes
- **WHEN** a client requests `GET /api/recipes?q=pasta&tags=main&time=0-60`
- **THEN** `items` contains only recipe A

### Requirement: Invalid filter parameters are rejected
`GET /api/recipes` SHALL answer `422` and name the parameter when a range is not `lower-upper` with whole numbers, when its lower bound is above its upper bound, or when a bound is outside the field's range: `time` below 0, `effort` outside 1 to 3, `kids` outside 0 to 10.

#### Scenario: Reversed range
- **WHEN** a client requests `GET /api/recipes?time=60-15`
- **THEN** the answer is `422` and names `time`

#### Scenario: Bound outside the field's range
- **WHEN** a client requests `GET /api/recipes?effort=0-9`
- **THEN** the answer is `422` and names `effort`

#### Scenario: Not a number
- **WHEN** a client requests `GET /api/recipes?kids=five-10`
- **THEN** the answer is `422` and names `kids`

### Requirement: The tag list endpoint returns tags with their use count
`GET /api/tags` SHALL return `200` with a JSON array of all stored tags. Each entry SHALL contain `name` (the stored spelling) and `recipes` (the number of recipes that carry the tag). The array SHALL be sorted by `recipes` in descending order, then by name regardless of case.

#### Scenario: Tags sorted by use
- **GIVEN** the tag `"main"` on 4 recipes, `"Pasta"` on 2 and `"fish"` on 2
- **WHEN** a client requests `GET /api/tags`
- **THEN** the answer is `[{"name": "main", "recipes": 4}, {"name": "fish", "recipes": 2}, {"name": "Pasta", "recipes": 2}]`

#### Scenario: No tags
- **GIVEN** no stored tags
- **WHEN** a client requests `GET /api/tags`
- **THEN** the answer is `200` with `[]`

### Requirement: Recipe answers name the photo
Every entry of the list answer and every answer in the format of the detail endpoint SHALL contain `photo`: a text that changes with every new photo, or `null` without a photo. Creating and replacing a recipe SHALL ignore `photo` in the body, and replacing a recipe SHALL keep its photo.

#### Scenario: Recipes with and without a photo
- **GIVEN** recipe A with a photo and recipe B without one
- **WHEN** a client requests the list and both details
- **THEN** `photo` is the same text in the list entry and the detail of A, and `null` for B

#### Scenario: Recipe with a photo is replaced
- **GIVEN** a recipe with a photo
- **WHEN** a client puts a new name for the recipe
- **THEN** the answer has the new name and the same `photo` as before

### Requirement: A recipe can name its source
Creating and replacing a recipe SHALL accept an optional `source_url`. Every answer in the format of the detail endpoint SHALL contain `source_url`: the stored address, or `null` without a source. A `source_url` that is missing, `null`, empty or only whitespace SHALL be stored as `null`. The entries of the list answer SHALL NOT contain `source_url`.

#### Scenario: Recipe with a source is created
- **WHEN** a client posts a valid recipe with `source_url` `"https://www.example.com/soup?id=7#steps"`
- **THEN** the answer is `201` with the same `source_url`
- **AND** `GET /api/recipes/{id}` returns the same `source_url`
- **AND** its entry in the list has no `source_url` key

#### Scenario: Source is removed
- **GIVEN** three recipes with a source
- **WHEN** a client replaces them with `source_url` `null`, `"  "` and without `source_url`
- **THEN** every answer is `200` with `source_url` `null`

### Requirement: The address of a source is completed and checked
The system SHALL trim the address and SHALL put `https://` in front when it does not start with `http://` or `https://` in any case. It SHALL store the result only if it is a web address: without whitespace, without a user name, with a host that is an IPv4 address or a name of at least two labels, and with a valid port if one is given. Otherwise create and replace SHALL answer `422`, name `source_url` with the message "This is not a web address. Enter only the address, for example www.example.com/soup." and store nothing.

#### Scenario: Missing scheme is added
- **WHEN** a client posts recipes with the `source_url` `" www.example.com/soup "`, `"example.com"` and `"example.com:8443/soup"`
- **THEN** the stored addresses are `"https://www.example.com/soup"`, `"https://example.com"` and `"https://example.com:8443/soup"`

#### Scenario: Complete addresses stay as they are
- **WHEN** a client posts recipes with the `source_url` `"http://192.168.1.5:8080/soup"`, `"HTTPS://Example.com/Soup"` and `"https://käse.example.de/rezept"`
- **THEN** the stored addresses are the same texts

#### Scenario: Other text is rejected
- **WHEN** a client posts a valid recipe with one of the `source_url` values `"Omas Kochbuch, Seite 12"`, `"Kochbuch"`, `"S.12"`, `"Soup https://www.example.com/soup"`, `"https://"`, `"https://localhost/soup"`, `"https://example.com:99999/soup"`
- **THEN** the answer is `422` and names only `source_url`, with the message for the user
- **AND** no recipe is stored

#### Scenario: Unsafe addresses are rejected
- **WHEN** a client posts a valid recipe with one of the `source_url` values `"javascript:alert(1)"`, `"JavaScript://example.com/%0aalert(1)"`, `"data:text/html,<b>x</b>"`, `"mailto:anna@example.com"`, `"ftp://example.com/soup"`, `"https://example.com@evil.example"`, `"https://example.com\\@evil.example"`
- **THEN** the answer is `422` and names only `source_url`
- **AND** no recipe is stored

#### Scenario: Rejected replace keeps the stored source
- **GIVEN** a recipe with the source `"https://www.example.com/soup"`
- **WHEN** a client replaces it with a new name and `source_url` `"Kochbuch"`
- **THEN** the answer is `422`, and the recipe keeps its name and source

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
