Every task is test first: write the failing test (pytest), then the minimal code, then refactor. Commit after each group. Tests use invented recipes and images made in the test; the real collection never goes into the repository. No task needs Docker or a server.

The tests of the import go into a new `backend/tests/test_recipe_import.py`. They call `cli.main([...])` on a database from `run_migrations` in `tmp_path`, with `settings.database_path` and `settings.upload_path` set there, as `test_cli.py` does. "Nothing is written" means: the rows of `recipes`, `tags` and `recipe_tags` and the files in the photo folder are the same as before. No existing test changes, except imports of names that move in group 1.

## 1. Shared code

- [x] 1.1 Refactoring without new behavior, with the existing tests green (design D2): `RecipeFields` and `RecipeWrite` in `app/schemas/recipe.py`; `resolve_tags` and the building of a `Recipe` from the checked fields in `app/db/recipe_store.py`, used by `create_recipe` (`replace_recipe` uses `resolve_tags`); `MAX_UPLOAD_BYTES` in `app/photos/images.py`, used by the photo route.

## 2. Command, file and entries

- [x] 2.1 Subcommand `import-recipes <file> [--write]` in `app/cli.py` (design D1); reading the file in `app/recipe_import.py`. Scenarios "Missing file", "Content is not a list of recipes", "The application has not been started yet". The tests in `test_cli.py` stay as they are and pass.
- [x] 2.2 `ImportedRecipe` and the check of all entries before anything else (design D2, D7). Scenarios "Invalid entries", "Same name twice in the file".

## 3. Plan and dry run

- [x] 3.1 The plan: numbers, skipped names, new tags; the report of the dry run. Scenarios "Dry run" (without the photo part), "Numbers continue", "Empty database" and "Existing and new tags", each checked on the report.

## 4. Import

- [x] 4.1 `--write` creates the recipes and tags in one transaction, with the same report. Scenarios "Import after the dry run" (without the photo part; compare every field with the answer of the API), "Values are stored as through the API", "Second run", "Name differs only in case", and "Numbers continue", "Empty database", "Existing and new tags" checked on the database.

## 5. Photos

- [x] 5.1 The folder `photos` and the check of `photo_file` (design D6). Scenarios "Photo outside the folder" (also a symbolic link that leads out of the folder; skip only this case where the system cannot create links) and "Photo folder is missing".
- [x] 5.2 Reading and processing in the dry run and in the import, one photo at a time; the size is checked before the file is read (design D5). Scenarios "Photo is imported", "Photos that cannot be used", and the photo parts of "Dry run" and "Import after the dry run". The photo of a skipped entry is not processed.
- [x] 5.3 Storing before the transaction and the cleanup (design D3, D4). Scenarios "Failure while saving" (the test creates a recipe with a planned number while the photos are processed), "Failure while storing a photo", "Stopped by the operator" (the processing raises `KeyboardInterrupt`). One more test: when the import is stopped after the commit, the files of the stored recipes stay.

## 6. Documentation

- [x] 6.1 README: a section "Importing a recipe collection" after "Managing accounts": the format of the file with a short invented example, the folder `photos`, copying both to `data/import/` on the device, the backup (link to the existing section), the dry run and the import with `docker compose exec recipebook python -m app.cli import-recipes /app/data/import/<file>`, running it when nobody uploads photos, and deleting `data/import/`.
- [x] 6.2 arc42 chapter 05 (`app/cli.py`, `app/recipe_import.py`, `app/db/recipe_store.py`, `app/schemas`) and one line in chapter 07; the line on `app/cli.py` in `CLAUDE.md`.

## 7. Verification

- [x] 7.1 Run `make -j4 check`; it passes twice in a row.

After the deployment, by the operator: scenario "Import on the device (manual check on the Raspberry Pi)".
