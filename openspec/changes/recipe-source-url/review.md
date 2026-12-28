# Review: recipe-source-url

## Round 1

Base `d9c4f26` · Head `13138b1` · 2026-12-28 · Reviewer: pi/qwen4

### Summary
The change implements all spec scenarios of the three delta specs with matching backend, unit and browser tests; every ticked task is really done. One MINOR finding: the address rule treats non-ASCII digits as digits, which yields a wrong error message or a stored address no browser can open.

### Verification
| step | result |
|---|---|
| `make -j4 check`, `make check-ui` | ✅ passed for this commit before the review (not re-run) |
| `uv run pytest tests/test_source_url.py` | ✅ 23 passed |
| `trail check` | ✅ no conflicts |

### Findings

#### R1 · MINOR · `backend/app/schemas/source_url.py:20-48`
`str.isdigit()` and `str.isalnum()` accept non-ASCII digits, so the rule misbehaves for two inputs. Probe: `normalize_source_url("example.com:\u00b2")` raises `ValueError` from `int("²")`; Pydantic turns it into a `422` whose message is "Value error, invalid literal for int() with base 10: '²'" instead of the message the spec SHALL show. And `"https://example.com:\u0661\u0662\u0663/x"` (Arabic-Indic port) is accepted and stored, but `new URL()` rejects it ("Invalid URL" in Node, a WHATWG parser), so the detail link is dead when clicked. Fix: check ASCII digits, e.g. `port.isascii() and port.isdigit()` and the same in `_is_ipv4` (or `[0-9]` in the regexes); add the two inputs to `test_source_url.py`.

- Recommendation: fix
- Decision: pending
- Status: open

### Notes
- All scenarios of `recipe-api`, `recipe-data-model` and `recipe-ui` have tests that fail without the implementation (named per test in `test_recipes_api.py`, `test_source_url.py`, `test_real_migrations.py`, the Vitest specs and `source.check.mjs`); the "without a source" combination is covered by `RecipeDetailView.test.ts` and the distance check in `source.check.mjs`.
- Existing tests: the diff only adds the new field to fixtures and expected bodies, as `tasks.md` allows; nothing deleted, skipped or loosened.
- Layering (ADR 0006), migration chain (head `12d02f7de535` on `4d90e8534817`), arc42 chapter 05 and the UI checks are in place; no new PrimeVue component is used.