## ADDED Requirements

### Requirement: Recipes store whether they suit meal prep
The system SHALL store for every recipe whether it suits meal prep, as yes or no in `meal_prep`. The value SHALL never be empty and SHALL be no when it is not given. Upgrading an existing database SHALL set all recipes to no and keep everything else unchanged.

#### Scenario: Value outside yes and no
- **WHEN** a recipe is written directly in the database with `meal_prep` 2 or empty
- **THEN** the database rejects it

#### Scenario: Upgrade of a database without meal prep
- **GIVEN** a database at the previous schema revision with two recipes, one of them with a tag, a photo name, a source and a planned day
- **WHEN** the migrations are run to the latest revision
- **THEN** all values, tags and planned recipes are unchanged, and both recipes have `meal_prep` no
- **AND** the database still rejects a recipe with `effort` 4 or `kids_favorite` 11

## MODIFIED Requirements

### Requirement: Recipes are stored with the fields of the paper system
The system SHALL persist recipes with the following fields: `nr` (integer), `name` (text), `effort` (integer), `time_minutes` (integer), `servings` (integer), `kids_favorite` (integer rating from 0 to 10), `ingredients` (free text, one line per ingredient), `steps` (free text, one line per step), `meal_prep` (yes or no), `created_at` and `updated_at` (timestamps). Only `nr` and `name` SHALL be required; `meal_prep` SHALL default to no, and every other field SHALL be allowed to be empty, so that incomplete paper recipes can be captured. The field `kid_friendly` SHALL no longer exist.

#### Scenario: Several recipes with tags are stored and read back
- **WHEN** at least three recipes are stored, each with all fields filled and one or more tags
- **THEN** reading them back returns every recipe with the same field values and the same set of tags
- **AND** multi-line `ingredients` and `steps` keep their line breaks

#### Scenario: Recipe with only the required fields
- **WHEN** a recipe is stored with only `nr` and `name`
- **THEN** it is accepted
- **AND** every other field except `meal_prep` and the timestamps reads back as empty

#### Scenario: Recipe without a number
- **WHEN** a recipe without `nr` is stored
- **THEN** the database rejects it

#### Scenario: Recipe without a name
- **WHEN** a recipe without `name` is stored
- **THEN** the database rejects it
