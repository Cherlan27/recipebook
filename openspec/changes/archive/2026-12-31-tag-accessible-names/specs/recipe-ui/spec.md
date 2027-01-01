## MODIFIED Requirements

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
