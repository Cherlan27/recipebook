## Why

The family has a recipe collection outside the app: 90 recipes, 83 of them with a photo. Entering them one by one in the form takes too long. The collection is already cleaned and stored as a JSON file, so the app only has to read it once. Closes #48.

## What Changes

- A new command on the server creates recipes from a JSON file: `python -m app.cli import-recipes <file>`, next to the account commands.
- Without a further option the command is a dry run: it shows what it would create and skip, and writes nothing. `--write` does the import.
- The import creates everything or nothing. Recipes with a name that already exists are skipped and reported, so a second run creates nothing twice.
- An entry follows the same rules as a recipe created through the API. An invalid entry or an unknown field stops the import and is named with its reason.
- An entry can name a photo file in the folder `photos` next to the JSON file. It is processed like an upload. A photo that is missing or cannot be used is reported, and the recipe is created without it.
- The README describes copying the files, the backup, the dry run and the import on the Raspberry Pi.

Not included: an import in the user interface, reading Notion files, loading photos from the internet, a repeated sync, the week calendar, updating recipes that exist.

## Capabilities

### New Capabilities
- `recipe-bulk-import`: the operator creates many recipes with their photos from a prepared file, on the server.

### Modified Capabilities

None. The rules of creating a recipe and of uploading a photo stay as they are; the import reuses them.

## Impact

- Backend: `app/cli.py`, a new module `app/recipe_import.py`, the write schema in `app/schemas/recipe.py`, a new module `app/db/recipe_store.py` for the code that the create route and the import share, and the upload limit, which moves to `app/photos/images.py`.
- No change to the API, the database schema, the frontend, the dependencies or the containers. No ADR: the command follows the account command (ADR-13), the photos follow ADR-17.
- Documentation: README, arc42 chapters 05 and 07, `CLAUDE.md`.
- The repository is public: the collection and its photos never go into it. Tests use invented recipes and generated images.
