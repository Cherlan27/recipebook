## MODIFIED Requirements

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
