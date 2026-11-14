## MODIFIED Requirements

### Requirement: Recipes are stored with the fields of the paper system
The system SHALL persist recipes with the following fields: `nr` (integer), `name` (text), `effort` (integer), `time_minutes` (integer), `servings` (integer), `kids_favorite` (integer rating from 0 to 10), `ingredients` (free text, one line per ingredient), `steps` (free text, one line per step), `created_at` and `updated_at` (timestamps). Only `nr` and `name` SHALL be required; every other field SHALL be allowed to be empty, so that incomplete paper recipes can be captured. The field `kid_friendly` SHALL no longer exist.

#### Scenario: Several recipes with tags are stored and read back
- **WHEN** at least three recipes are stored, each with all fields filled and one or more tags
- **THEN** reading them back returns every recipe with the same field values and the same set of tags
- **AND** multi-line `ingredients` and `steps` keep their line breaks

#### Scenario: Recipe with only the required fields
- **WHEN** a recipe is stored with only `nr` and `name`
- **THEN** it is accepted
- **AND** every other field except the timestamps reads back as empty

#### Scenario: Recipe without a number
- **WHEN** a recipe without `nr` is stored
- **THEN** the database rejects it

#### Scenario: Recipe without a name
- **WHEN** a recipe without `name` is stored
- **THEN** the database rejects it

## ADDED Requirements

### Requirement: Kids' favorite is limited to 0 to 10
The database SHALL reject a `kids_favorite` value outside the range 0 to 10, even when the value is written directly to the database, bypassing the application's data model. An empty `kids_favorite` SHALL be allowed and means "not rated". 0 SHALL be a valid rating, distinct from empty.

#### Scenario: Rating at the bounds
- **WHEN** recipes with `kids_favorite` 0 and 10 are stored
- **THEN** both are accepted and read back with the same value

#### Scenario: Rating out of range
- **WHEN** a recipe with `kids_favorite` -1 or 11 is written directly to the database
- **THEN** the database rejects it

#### Scenario: Not rated
- **WHEN** a recipe is stored without `kids_favorite`
- **THEN** it is accepted and `kids_favorite` reads back as empty, not as 0

### Requirement: Upgrading replaces kid-friendliness with an empty rating
Upgrading a database that stores `kid_friendly` SHALL replace that column with `kids_favorite`. Stored `kid_friendly` values SHALL NOT be converted: `kids_favorite` SHALL be empty for every existing recipe. All other recipe fields and all tag links SHALL be kept, and the range 0 to 10 SHALL be enforced after the upgrade.

#### Scenario: Upgrade of a database with recipes
- **GIVEN** a database at the previous schema revision with recipes whose `kid_friendly` is `yes`, `with_adjustments`, `no`, and empty, and a recipe that carries a tag
- **WHEN** the migrations are run to the latest revision
- **THEN** the `kid_friendly` column no longer exists
- **AND** `kids_favorite` is empty for every recipe
- **AND** all other fields and the tag link are unchanged
- **AND** a `kids_favorite` of 11 written directly to the database is rejected

#### Scenario: Upgrade on the Raspberry Pi
- **GIVEN** the deployed database on the Raspberry Pi at the previous schema revision
- **WHEN** the new version is started
- **THEN** an `app.db.bak-*` backup exists and the application starts
- **AND** this is verified manually as part of the deployment check

## REMOVED Requirements

### Requirement: Kid-friendliness is limited to the defined values
**Reason**: `kid_friendly` is replaced by the 0 to 10 rating `kids_favorite` (#19).
**Migration**: The schema migration drops `kid_friendly` without converting it; `kids_favorite` starts empty (no real recipes exist yet). See "Upgrading replaces kid-friendliness with an empty rating".
