## Context

See proposal.md for the motivation. The command runs inside the container of the running application (`docker compose exec`), so it shares the 512 MB of memory and the SQLite file with it. The largest photo of the collection has 3.9 million pixels.

## Goals / Non-Goals

**Goals:** a safe single run by the operator, with the same rules as the API.

**Non-Goals:** speed, a general import format, an import by other users.

## Decisions

**D1 – One module for the import, a thin command.** `app/recipe_import.py` reads, checks, plans and writes; `app/cli.py` only parses the arguments (subcommands of `argparse`) and prints. The account commands keep their arguments, texts and exit codes. The import opens its own engine from the current `settings.database_url` with `create_engine_with_foreign_keys`. Exit code 0 for a dry run and an import, 1 when the command stops.

**D2 – Shared code instead of copied rules.** The schema splits into `RecipeFields` (all fields without `nr`) and `RecipeWrite(RecipeFields)` with `nr`; `ImportedRecipe(RecipeFields)` adds `photo_file` and forbids unknown fields. `resolve_tags` and the building of a `Recipe` from the checked fields move from the create route to `app/db/recipe_store.py`; route and import use them. Rejected: calling the HTTP API. It needs a login on the command line and cannot create all or nothing.

**D3 – Photos first, then one short transaction.** Processing 83 photos takes up to a few minutes on the Raspberry Pi. In an open write transaction it would block the application. So the import plans, processes and stores the photos one after the other, and then inserts all recipes in one transaction. When someone creates a recipe in the meantime, its number is taken, the unique `nr` stops the import, and the operator runs it again.

**D4 – Cleanup keeps what the database refers to.** The import notes each photo token before it writes the files. When it stops, also by Ctrl+C, it deletes the files of every token that no recipe refers to. When it cannot read the database, it keeps the files: an orphaned file is harmless, a recipe that points to a missing file is not (ADR-17). A killed process can leave orphaned files; this is accepted.

**D5 – The dry run does the full work except writing.** It also processes every photo in memory, so it reports the same problems as the import. It does not create the database file or the photo folder. Rejected: checking only whether the files exist, because a damaged photo would show up only in the import.

**D6 – Fixed place for the photos.** They lie in `photos` next to the JSON file; there is no option for another folder. `photo_file` is a plain file name. A path, or a link that leads out of the folder, makes the entry invalid. When entries name photos and the whole folder is missing, the command stops: this is a wrong copy, not a missing photo.

**D7 – The same name twice in the file is an error.** Skipping the second one would lose a recipe without a clear sign. Names are compared with `search_key`, as in the search.

## Risks / Trade-offs

- [A photo upload in the app at the same time needs memory in the same container] → the README says to run the import when nobody uploads photos.
- [The report shows photo problems, but the import goes on without these photos] → the dry run shows them first; a photo can be added later in the form.
