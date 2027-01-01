# recipe-bulk-import Specification

## Purpose
Lets the operator create many recipes with their tags and photos once from a prepared file, on the server, all or nothing and by the rules of the API.

## Requirements

### Requirement: The operator imports recipes from a file
The command `python -m app.cli import-recipes <file>` SHALL read a JSON file in UTF-8 that contains a list of recipes. An entry SHALL have the fields of a recipe in `POST /api/recipes` without `nr`, and MAY name a photo in `photo_file`. A file that is missing, cannot be read, is not JSON or does not contain a list SHALL stop the command with a message that names the file and the reason. When the command stops, it SHALL exit with a non-zero code and write nothing. The account commands SHALL keep working as before.

#### Scenario: Missing file
- **WHEN** the operator runs the command with a file that does not exist
- **THEN** the message names the file, the exit code is not zero, and nothing is written

#### Scenario: Content is not a list of recipes
- **WHEN** the operator runs the command with a file that contains broken JSON, with one that is not UTF-8, and with one that contains a JSON object
- **THEN** each run names the file and the reason, exits with a non-zero code, and writes nothing

#### Scenario: The application has not been started yet
- **GIVEN** the database file does not exist, or it has no tables
- **WHEN** the operator runs the command
- **THEN** the message says to start the application once first, the exit code is not zero, and no database file was created

### Requirement: Without an option nothing is written
Without `--write` the command SHALL be a dry run: it SHALL report what an import would do and SHALL NOT change the database or the photo folder. The report SHALL contain the number and the name of every recipe to create, the names that are skipped, the new tags, and every photo that cannot be used with its reason. It SHALL say that nothing was written and how to import. The import with `--write` SHALL give the same report about what it did.

#### Scenario: Dry run
- **GIVEN** a database with the recipe "Soup" and a file with "soup", two new recipes, one of them with a usable photo, and one with a photo that is missing
- **WHEN** the operator runs the command without `--write`
- **THEN** the report contains the numbers and names of the recipes to create, "soup" as skipped, the new tags and the missing photo
- **AND** the exit code is zero, the recipes and tags in the database are the same as before, and the photo folder contains no file

#### Scenario: Import after the dry run
- **GIVEN** the same database and file
- **WHEN** the operator runs the command with `--write`
- **THEN** the report has the same recipes, numbers, skipped names, new tags and photo problems as the dry run
- **AND** the recipes are in the list and the detail of the API with all their fields

### Requirement: The import creates everything or nothing
The import SHALL create all new recipes, their tags and their photos together. When it stops for any reason before that is done, the database SHALL be the same as before and no photo file of this run SHALL remain. The message SHALL say that nothing was imported.

#### Scenario: Failure while saving
- **GIVEN** a file with two new recipes with photos
- **WHEN** saving fails because one of the planned numbers was taken by another recipe in the meantime
- **THEN** the exit code is not zero and the message says that nothing was imported
- **AND** no recipe and no tag of the file is stored, and the photo folder contains no file

#### Scenario: Failure while storing a photo
- **WHEN** the second of two photo files cannot be written, for example because the disk is full
- **THEN** no recipe and no tag of the file is stored, and the photo folder contains no file

#### Scenario: Stopped by the operator
- **WHEN** the operator stops the import with Ctrl+C while the photos are processed
- **THEN** no recipe and no tag of the file is stored, and the photo folder contains no file

### Requirement: Entries follow the rules of the API
Every entry SHALL be checked and stored by the rules of `POST /api/recipes`. A field that is not known, also `nr`, SHALL make the entry invalid. Two entries with the same name SHALL be invalid, compared like the search without regard to case, surrounding spaces and the form of umlauts. One invalid entry SHALL stop the command before anything is written. The message SHALL name every invalid entry by its position and name, and the field and the reason.

#### Scenario: Invalid entries
- **WHEN** the file contains a valid entry, one with `effort` 4, one with the unknown field `zeit`, one with `nr`, and one without a name
- **THEN** the message names the four invalid entries, each with its position, the field and the reason, and the name where there is one
- **AND** the exit code is not zero and nothing is written, also with `--write`

#### Scenario: Same name twice in the file
- **WHEN** the file contains "Käsekuchen" and " käsekuchen "
- **THEN** the message names both entries, the exit code is not zero, and nothing is written

#### Scenario: Values are stored as through the API
- **WHEN** an entry has a name with surrounding spaces and the source `example.com/soup`, and it is imported
- **THEN** the name is stored without the spaces and the source as `https://example.com/soup`

### Requirement: Existing recipes stay as they are
An entry whose name matches an existing recipe SHALL be skipped and reported, compared by the same rule as above. The existing recipe SHALL NOT change, and the photo of a skipped entry SHALL NOT be processed.

#### Scenario: Second run
- **GIVEN** a file that was imported
- **WHEN** the operator imports it again
- **THEN** every entry is reported as skipped, the exit code is zero, and the recipes, tags and photo files are the same as before

#### Scenario: Name differs only in case
- **GIVEN** a recipe "Käsekuchen" with 4 servings
- **WHEN** a file with "KÄSEKUCHEN" and 8 servings is imported
- **THEN** the entry is skipped and the recipe still has its name and 4 servings

### Requirement: New recipes get the next numbers
New recipes SHALL get consecutive numbers in the order of the file, starting after the highest existing number. Skipped entries SHALL NOT use a number.

#### Scenario: Numbers continue
- **GIVEN** recipes with the numbers 1 and 7, the second named "Soup"
- **WHEN** a file with "Curry", "Soup" and "Bread" is imported
- **THEN** "Curry" has the number 8 and "Bread" has the number 9

#### Scenario: Empty database
- **WHEN** a file with two recipes is imported into a database without recipes
- **THEN** they have the numbers 1 and 2

### Requirement: Tags are reused
The import SHALL reuse an existing tag without regard to case and SHALL create every other tag once. A reused tag SHALL keep its spelling.

#### Scenario: Existing and new tags
- **GIVEN** the tag "Beilage"
- **WHEN** a file is imported in which one recipe has the tags "beilage" and "Vegetarisch" and another one has "vegetarisch"
- **THEN** the tags are "Beilage" and "Vegetarisch", and both recipes carry "Vegetarisch"
- **AND** the report names only "Vegetarisch" as new

### Requirement: Photos are imported like uploads
A photo SHALL be read from the folder `photos` next to the JSON file and SHALL go through the same processing and limits as an upload. When the file is missing, is too large, is not a photo or cannot be decoded, the recipe SHALL be created without a photo, and the report SHALL name the recipe, the file and the reason. `photo_file` SHALL be a plain file name inside the folder; anything else makes the entry invalid. When entries name photos and the folder does not exist, the command SHALL stop.

#### Scenario: Photo is imported
- **WHEN** an entry with a JPEG of 2000 × 1000 pixels is imported
- **THEN** the recipe has a photo, and the API serves it with at most 1600 pixels on the longest side, without metadata

#### Scenario: Photos that cannot be used
- **WHEN** entries name a missing file, a text file with the ending `.jpg`, a file of 15 MB plus one byte, and a PNG with more than 16 million pixels, and they are imported
- **THEN** all four recipes are created without a photo, the exit code is zero, and the report names each of them with the file and the reason

#### Scenario: Photo outside the folder
- **WHEN** entries have the `photo_file` values `../secret.jpg`, `..\secret.jpg`, `/etc/secret.jpg`, `sub/secret.jpg`, `..` and an empty text
- **THEN** every one of these entries is invalid, no file outside the folder is read, and nothing is written

#### Scenario: Photo folder is missing
- **WHEN** an entry names a photo and there is no folder `photos` next to the file
- **THEN** the message names the folder, the exit code is not zero, and nothing is written

### Requirement: The guide covers the import on the device
The README SHALL describe the import on the Raspberry Pi: copying the file and the photos, the backup of the database, the dry run, the import, and deleting the copied files.

#### Scenario: Import on the device (manual check on the Raspberry Pi)
- **GIVEN** a deployment with recipes
- **WHEN** the operator follows the guide with the collection
- **THEN** the dry run names the recipes to create and every photo problem, and the import reports the same
- **AND** the recipes from before are unchanged, and the new ones are in the app with their photos, tags and the meal prep mark
