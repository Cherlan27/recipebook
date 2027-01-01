# Recipe Data Model Specification

## Purpose

Defines how recipes, their tags, and the links between them are persisted, and which integrity rules the stored data must always satisfy, so that all recipe features share one data basis compatible with the existing paper recipe system.

## Requirements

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

### Requirement: Recipe numbers are unique
The database SHALL reject a recipe whose `nr` is already used by another recipe, independent of any application-level check.

#### Scenario: Duplicate recipe number
- **GIVEN** a stored recipe with `nr` 12
- **WHEN** another recipe with `nr` 12 is written to the database
- **THEN** the database rejects it
- **AND** the existing recipe is unchanged

### Requirement: Effort is limited to 1 to 3
The database SHALL reject an `effort` value outside the range 1 to 3, even when the value is written directly to the database, bypassing the application's data model. An empty `effort` SHALL be allowed.

#### Scenario: Effort within range
- **WHEN** recipes with `effort` 1, 2, and 3 are stored
- **THEN** all of them are accepted

#### Scenario: Effort out of range
- **WHEN** a recipe with `effort` 0 or 4 is written directly to the database
- **THEN** the database rejects it

### Requirement: Timestamps are maintained automatically
The system SHALL set `created_at` and `updated_at` when a recipe is created, and SHALL update `updated_at` whenever a stored recipe is changed through the application, without the caller supplying either value. `created_at` SHALL NOT change after creation. Timestamps SHALL be recorded in UTC.

#### Scenario: Recipe is created
- **WHEN** a recipe is stored without timestamps
- **THEN** `created_at` and `updated_at` are both set to the time of creation

#### Scenario: Recipe is changed
- **GIVEN** a stored recipe
- **WHEN** one of its fields is changed and saved
- **THEN** `updated_at` is later than before the change
- **AND** `created_at` is unchanged

### Requirement: Tags are free-form, trimmed, and unique regardless of case
The system SHALL let tags be created with any non-empty name; there is no fixed list. Leading and trailing whitespace SHALL be removed before a tag is stored. Tag names SHALL be unique regardless of letter case, including non-ASCII letters such as German umlauts, and regardless of Unicode composition form (a letter written as one code point or as base letter plus combining mark is the same letter). Case folding treats `ß` and `ss` as equal. The stored spelling SHALL be the one used when the tag was first created.

#### Scenario: Tag name with surrounding whitespace
- **WHEN** a tag named `"  Pasta  "` is created
- **THEN** it is stored with the name `"Pasta"`

#### Scenario: Same name in different case
- **GIVEN** a stored tag `"Pasta"`
- **WHEN** a tag named `"pasta"` or `" PASTA "` is created
- **THEN** it is rejected as a duplicate
- **AND** the stored tag keeps the name `"Pasta"`

#### Scenario: Same name in different case with umlauts
- **GIVEN** a stored tag `"Österreichisch"`
- **WHEN** a tag named `"österreichisch"` is created
- **THEN** it is rejected as a duplicate

#### Scenario: Same name in a different Unicode form
- **GIVEN** a stored tag `"Österreichisch"` written with the precomposed letter `Ö`
- **WHEN** a tag is created with the same text written as `O` followed by a combining diaeresis
- **THEN** it is rejected as a duplicate

#### Scenario: Sharp s and double s
- **GIVEN** a stored tag `"Maße"`
- **WHEN** a tag named `"Masse"` is created
- **THEN** it is rejected as a duplicate

#### Scenario: Empty tag name
- **WHEN** a tag is created whose name is empty or consists only of whitespace
- **THEN** it is rejected

### Requirement: Recipes and tags are linked many-to-many
A recipe SHALL be able to carry any number of tags, and a tag SHALL be able to be attached to any number of recipes. The same tag SHALL be attached to a given recipe at most once.

#### Scenario: One tag on several recipes
- **WHEN** the tag `"Vegetarian"` is attached to two different recipes
- **THEN** both recipes list `"Vegetarian"` among their tags
- **AND** only one tag `"Vegetarian"` exists

#### Scenario: Same tag attached twice to one recipe
- **GIVEN** a recipe that carries the tag `"Quick"`
- **WHEN** a second link between that recipe and `"Quick"` is written to the database
- **THEN** the database rejects it

### Requirement: Deleting a recipe or a tag removes only its links
At the database level, deleting a recipe SHALL remove the links between that recipe and its tags, and the tags themselves SHALL remain. Deleting a tag SHALL remove it from every recipe it was attached to, and the recipes themselves SHALL remain. The database SHALL enforce this, so that no link refers to a recipe or tag that no longer exists. Removing tags that no recipe carries anymore is a rule of the recipe API, not of the database.

#### Scenario: Recipe is deleted
- **GIVEN** two recipes that both carry the tag `"Soup"`
- **WHEN** one of the recipes is deleted
- **THEN** no link to the deleted recipe remains
- **AND** the tag `"Soup"` still exists
- **AND** the other recipe still carries the tag `"Soup"`

#### Scenario: Recipe is deleted directly in the database
- **GIVEN** a recipe that carries tags
- **WHEN** the recipe row is deleted with a direct database statement, bypassing the application's data model
- **THEN** no link to the deleted recipe remains
- **AND** the tags still exist

#### Scenario: Tag is deleted
- **GIVEN** a recipe that carries the tags `"Soup"` and `"Quick"`
- **WHEN** the tag `"Quick"` is deleted
- **THEN** the recipe still exists and carries only the tag `"Soup"`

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

### Requirement: Recipes carry a search key of their name
Every recipe SHALL store a search key of its name: the name after Unicode NFC normalization, trimming and case folding. The key SHALL be set whenever the name is set, on create and on change, and SHALL never be empty.

#### Scenario: Key follows the name
- **WHEN** a recipe named `" Käsespätzle "` is stored and later renamed to `"Maße Brot"`
- **THEN** its search key is first `"käsespätzle"` and then `"masse brot"`

### Requirement: Upgrading fills the search key of existing recipes
Upgrading a database without the search key SHALL add it and fill it for every existing recipe from its name. All other recipe fields and all tag links SHALL be kept.

#### Scenario: Upgrade of a database with recipes
- **GIVEN** a database at the previous schema revision with the recipes `"Käsespätzle"` and `"Lentil soup"`, one of them with a tag
- **WHEN** the migrations are run to the latest revision
- **THEN** the search keys are `"käsespätzle"` and `"lentil soup"`
- **AND** all other fields and the tag link are unchanged

#### Scenario: Upgrade on the Raspberry Pi
- **GIVEN** the deployed database on the Raspberry Pi at the previous schema revision
- **WHEN** the new version is started
- **THEN** an `app.db.bak-*` backup exists, the application starts, and searching for a stored recipe with an umlaut in its name finds it
- **AND** this is verified manually as part of the deployment check

### Requirement: Recipes store the name of their photo
The system SHALL store the name of the photo with the recipe, and SHALL allow it to be empty. The image itself SHALL NOT be stored in the database. Upgrading an existing database SHALL keep all recipes unchanged, without a photo.

#### Scenario: Upgrade of a database with recipes
- **GIVEN** a database of the previous version with two recipes, tags and a planned recipe
- **WHEN** the migration runs
- **THEN** all values, tags and planned recipes are unchanged
- **AND** both recipes have no photo

### Requirement: Recipes store the address of their source
The system SHALL store one web address as the source of a recipe in `source_url`, and SHALL allow it to be empty. Upgrading an existing database SHALL keep all recipes unchanged, without a source.

#### Scenario: Upgrade of a database without sources
- **GIVEN** a database at the previous schema revision with two recipes, one of them with a tag, a photo name and a planned day
- **WHEN** the migrations are run to the latest revision
- **THEN** all values, tags and planned recipes are unchanged
- **AND** both recipes have no source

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
