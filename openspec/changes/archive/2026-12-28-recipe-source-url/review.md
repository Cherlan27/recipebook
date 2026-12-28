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
- Decision: fix
- Status: fixed

#### R2 · MINOR · `frontend/src/views/RecipeDetailView.vue`, `.meta-row` (added by the coordinator)
The `.meta-row` element is always rendered. A recipe with neither tags nor a source gets an empty flex item and one more gap: measured in the browser, the distance from the tiles to the plan row is 28 px instead of 14 px at 390 and 1280 px. This breaks "Without a source the page SHALL look as before". Fix: render `.meta-row` only when there are tags or a source. Add a Vitest test and extend the check "recipe without a source keeps its distances" with a recipe without tags and source (tiles to plan row 14 px).

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R3 · MINOR · `frontend/ui-checks/source.check.mjs`, "layout of the source at each width" (added by the coordinator)
The check cannot fail for a long domain: `measured.cut || measured.notCut` is always true. So nothing proves "a domain that is wider than the line is cut with …, and the icon stays visible". For the short domain and the six tags the position is only checked at 1280 px. Fix: state the expected result per width and recipe. Measured in the correct app: long domain at 390 px `cut` true, `below` true, right edge of the icon inside the window; long domain at 1280 px `cut` false, `sameLine` true; short domain at 390 px `sameLine` true; six tags at 390 px `below` true, at 1280 px `sameLine` true. Measure 320 and 768 px the same way and check that the values agree with the scenario before you write them down.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R4 · MINOR · `backend/tests/test_recipes_api.py:730` (added by the coordinator)
`"https://example.com\@evil.example"` has the invalid escape `\@`, which Python reports as a `SyntaxWarning` and will refuse in a later version. Fix: write `\\@`, as in `test_source_url.py`. The tested value stays the same.

- Recommendation: fix
- Decision: fix
- Status: fixed

### Notes
- All scenarios of `recipe-api`, `recipe-data-model` and `recipe-ui` have tests that fail without the implementation (named per test in `test_recipes_api.py`, `test_source_url.py`, `test_real_migrations.py`, the Vitest specs and `source.check.mjs`); the "without a source" combination is covered by `RecipeDetailView.test.ts` and the distance check in `source.check.mjs`.
- Existing tests: the diff only adds the new field to fixtures and expected bodies, as `tasks.md` allows; nothing deleted, skipped or loosened.
- Layering (ADR 0006), migration chain (head `12d02f7de535` on `4d90e8534817`), arc42 chapter 05 and the UI checks are in place; no new PrimeVue component is used.