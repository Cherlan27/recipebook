## ADDED Requirements

### Requirement: Recipes store the name of their photo
The system SHALL store the name of the photo with the recipe, and SHALL allow it to be empty. The image itself SHALL NOT be stored in the database. Upgrading an existing database SHALL keep all recipes unchanged, without a photo.

#### Scenario: Upgrade of a database with recipes
- **GIVEN** a database of the previous version with two recipes, tags and a planned recipe
- **WHEN** the migration runs
- **THEN** all values, tags and planned recipes are unchanged
- **AND** both recipes have no photo
