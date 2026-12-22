## ADDED Requirements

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
