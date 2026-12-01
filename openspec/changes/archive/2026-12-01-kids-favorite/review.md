# Review: kids-favorite

## Round 1

Base `ea7eb14` · Head `23bccfb` · 2026-11-18 · Reviewer: claude-opus-5-5

### Summary
The change matches the specs and issue #19: column, CHECK, migration, API, and views are replaced, and every scenario has a test. Upgrade, downgrade, and re-upgrade work on a database with data (probe below). One stale reference to `KidFriendly` is left in `CLAUDE.md`.

### Verification
| step | result |
|---|---|
| `make check` | ✅ pytest 69 passed, vitest 33 passed, `vue-tsc` + vite build ok, openspec 7/7 valid |
| `trail check` | ✅ no conflicts (0 learnings) |
| probe: `run_migrations` → insert `kids_favorite` 7 → `alembic downgrade aee96801fd95` → `upgrade head` | ✅ `kid_friendly` back with one CHECK (`maybe` rejected), value `null`; re-upgrade restores `ck_recipes_kids_favorite_range` and `ck_recipes_effort_range` |
| `trail grep "kid_friendly"` / `"KidFriendly"` | ✅ only migrations and absence asserts in tests |

### Findings

#### R1 · MINOR · `CLAUDE.md:45`
`CLAUDE.md` still lists `KidFriendly` as a model in `recipe.py`; the enum is removed. When the next agent (#9 form, #10 filter) reads `CLAUDE.md`, it looks for or imports `KidFriendly` and fails with `ImportError`. Proof: the line reads "SQLAlchemy models: `Recipe`, `KidFriendly`, `recipe_tags`"; task 4.2 missed it because trail does not index `CLAUDE.md`. Fix: drop `KidFriendly,` from that line.

- Recommendation: fix — one word, and `CLAUDE.md` enters every agent's context.
- Decision: fix. The human also asked to fix nit N1 (test name with the apostrophe) in the same fix.
- Status: fixed

### Nits
- N1 · `frontend/src/views/RecipeListView.test.ts:58` — test name "kids favorite" lacks the apostrophe used in the label ("Kids' favorite").
