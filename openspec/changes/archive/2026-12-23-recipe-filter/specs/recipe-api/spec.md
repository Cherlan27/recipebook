## MODIFIED Requirements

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

## ADDED Requirements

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
