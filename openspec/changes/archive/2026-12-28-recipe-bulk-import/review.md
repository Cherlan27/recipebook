# Review: recipe-bulk-import

## Round 1

Base `origin/main` @ 878a490 · Head 2718fae · 2026-12-28 · Reviewer: claude/opus

### Summary
The import itself is all or nothing and changes no existing recipe; every probe confirmed this, also Ctrl+C during a waiting commit. The cleanup after a stop asks the database the wrong question, so it can give a false message and leave photo files (R1). Two tests do not prove what they name, one of them for "everything or nothing" (R2, R3).

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ backend 395 passed, 1 skipped (symbolic link, not possible on this system); frontend 516 passed; build ok; openspec 14 passed |
| `trail check` | ✅ no conflicts |
| Probe: number 1 or 2 taken during the photos | ✅ nothing stored, no files, exit 1 (message: R4) |
| Probe: Ctrl+C, once and twice, while the commit waits for a reader | ✅ recipes stored, files stay, message correct |
| Probe: a second import finishes during the photos of the first | ❌ R1 |
| Mutations of `recipe_import.py` on a copy, `test_recipe_import.py` | ❌ commit per recipe: all pass (R2); no UTF-8 handling: all pass (R3); file read before the size check: all pass (N1); dry run without photos: 2 fail, as it should |

`make check-ui` and `make check-proxy` were not run: the change touches no UI and no deployment file.

### Findings

#### R1 · MAJOR · `backend/app/recipe_import.py:165`
`_stored_after_stop` looks for the number and name of the first planned recipe, not for the photo tokens of this run. Design D4 says: delete the files of every token that no recipe refers to.
When another import finishes, or somebody creates the first recipe in the app, while the photos are processed, this run fails on the unique `nr` but reports "The import was stored before the command stopped" and keeps its files. A second import is realistic: a lost SSH connection can leave the first one running.
Proof: probe with two runs, 2 recipes stored, 8 files instead of 4, wrong message. Probe with only "Curry" created by hand: "stored", although nothing of this run was. The spec requires "nothing was imported" and no files of this run.
By reading: if the first recipe is renamed or deleted between the commit and the check, the files of all stored recipes are deleted. The window is very short.
Fix: read which tokens of the run are in `recipes.photo` and delete only the others. For a run without photos, decide the message in another way, for example a flag set after the commit. Add a test with the same number and the same name.

- Recommendation: fix — contradicts the spec and D4, and the operator gets a false success message
- Decision: fix
- Status: fixed

#### R2 · MAJOR · `backend/tests/test_recipe_import.py:684`
No test proves that the recipes are stored in one transaction. In "Failure while saving" the other recipe takes number 1, so the first insert fails and nothing could be stored before it. The test with Ctrl+C in the transaction also stops at the first recipe.
Proof: with `session.commit()` inside the loop of `_store` all tests pass. With number 2 taken, that mutation leaves "Curry" stored; the real code stores nothing.
Fix: let the other recipe take number 2, the number of the second entry, and stop with Ctrl+C at the second recipe.

- Recommendation: fix — the code is correct today, but the most important promise has no test
- Decision: fix
- Status: fixed

#### R3 · MAJOR · `backend/tests/test_recipe_import.py:157`
The test for a file that is not UTF-8 writes the file to `env.root`, but `run_import` reads from `env.import_dir`. The command answers "does not exist", and the test passes because it checks only the file name. This part of the scenario "Content is not a list of recipes" has no test, so the tick of task 2.1 is wrong.
Proof: printed the message of the test; removed the `UnicodeDecodeError` branch and all tests still pass. With the file in the right folder the real code answers "is not UTF-8 text".
Fix: write the bytes with `env.write_json(...)` and check the reason in the message.

- Recommendation: fix — one line, and the scenario gets its test
- Decision: fix
- Status: fixed

#### R4 · MINOR · `backend/app/recipe_import.py:162`
When somebody creates a recipe during the photos, the message contains the raw SQLAlchemy error: the SQL statement, all values with the full ingredients and steps, and a link. It does not say that a number was taken or that the operator can run the import again, which is the plan in design D3.
Proof: probe with a taken number; the text of the steps was in the output.
Fix: catch `IntegrityError` and say that a recipe was created in the meantime and to run the command again; for other database errors print only `exc.orig`.

- Recommendation: fix — this is the one failure the design expects, and the operator must understand it
- Decision: fix
- Status: fixed

### Nits
- N1 · `backend/tests/test_recipe_import.py:647` — the test replaces `make_versions`, so it also passes when the file is read before the size check; make `Path.read_bytes` fail instead. Decision: fix. Fixed.
- N2 · `backend/tests/test_recipe_import.py` — imports in the middle of the file (`types`, `io`, `struct`, `zlib`, `PIL`, `recipe_import`); move them to the top. Decision: fix. Fixed.
- N3 (coordinator) · `backend/app/recipe_import.py:68` — the comment says that the transaction runs outside the event loop; only the photos do. Decision: fix. Fixed.
