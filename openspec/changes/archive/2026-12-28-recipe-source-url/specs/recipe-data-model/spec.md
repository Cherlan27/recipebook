## ADDED Requirements

### Requirement: Recipes store the address of their source
The system SHALL store one web address as the source of a recipe in `source_url`, and SHALL allow it to be empty. Upgrading an existing database SHALL keep all recipes unchanged, without a source.

#### Scenario: Upgrade of a database without sources
- **GIVEN** a database at the previous schema revision with two recipes, one of them with a tag, a photo name and a planned day
- **WHEN** the migrations are run to the latest revision
- **THEN** all values, tags and planned recipes are unchanged
- **AND** both recipes have no source
