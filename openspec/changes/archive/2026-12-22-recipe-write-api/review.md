# Review: recipe-write-api

## Round 1

Base `f1cb492` (proposal) · Head `304a9db` · 2026-12-22 · Reviewer: pi/qwen4

### Summary

The change implements all five write endpoints' scenarios from the delta specs with matching tests, and every ticked task is really done. `make check` passes (86 backend, 58 frontend, 8 openspec items); `trail check` passes. Two minor robustness/coverage gaps, no merge blockers.

### Verification

| step | result |
|---|---|
| `make check` | ✅ 86 backend, 58 frontend tests, type-checked build, openspec validate 8/8 (the 1 pytest warning is a pre-existing Starlette deprecation) |
| `trail check` | ✅ exit 0, no conflicts |

### Findings

#### R1 · MINOR · `backend/app/api/routes/recipes.py:49-70`

`_commit_or_conflict` maps any `IntegrityError` at commit to a `409` for `nr`, and `_raise_nr_conflict` dereferences `existing.name` without a `None` check. When two concurrent POSTs create the same new tag name (or any other unique-constraint race besides `nr`), the loser either gets a raw 500 from the flush in `_resolve_tags` or a `409` whose lookup finds no recipe and crashes with `AttributeError`. Single-user app on the Pi makes this unlikely; the specs do not define behaviour for tag races. Proof: read of lines 29-70, no probe (race not reproducible deterministically).

- Recommendation: skip — out of spec scope, unrealistic for the deployment.
- Decision: fix — the code does not meet design D2 (an `IntegrityError` on `nr` must answer `409`): on `PUT` the autoflush raises it before `_commit_or_conflict`. Fix: (A) catch `IntegrityError` around the whole write, from the first flush to the commit, and tell the constraint apart by the SQLite message: `recipes.nr` gives the D2 `409` (without `recipe` if the holder is gone), any other constraint is re-raised; (B) create tags with `INSERT … ON CONFLICT(name_key) DO NOTHING` and read them back, so a tag race no longer raises at all. Each case gets a deterministic test that simulates the race (e.g. monkeypatch the pre-check or insert the conflicting row first), no threads.
- Status: fixed

#### R2 · MINOR · `backend/tests/test_recipes_api.py`

The spec requirement "Invalid input is rejected per field" lists `nr` "not an integer" (e.g. `"abc"`) as invalid, but no test posts a non-integer `nr`. FastAPI's type coercion makes a 422 near-certain, so this is a one-line coverage gap, not a likely bug. Proof: grep of the test file finds tests for missing and `nr: 0`, none for a wrong type.

- Recommendation: skip — covered by the framework, scenario tests all pass.
- Decision: skip
- Status: open

### Nits

- N1 · `backend/app/api/routes/recipes.py:134` — file ends without a newline.
- N2 · `backend/tests/test_recipes_api.py` — several tests separated by one blank line instead of two; seven trailing blank lines at end of file.
- N3 · `backend/tests/test_recipe_model.py:312` — missing second blank line before the new test.