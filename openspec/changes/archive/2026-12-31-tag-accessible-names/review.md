# Review: tag-accessible-names

## Round 1

Base `origin/main` @ cba1021 · Head c116102 · 2026-12-31 · Reviewer: claude/opus

### Summary
The two changed attributes fix the names in both tag fields, and every new scenario has a browser check. The three checks of the names fail without the fix with "[object Object]"; the two checks of picking and removing pass with and without it, as task 1.3 says. No findings, and no race found in the new checks.

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ twice: 398 backend tests, 516 frontend tests, build, 15 OpenSpec items |
| `make check-ui` | ✅ 141 checks, 5 of them in `tags.check.mjs` |
| `trail check` | ✅ no conflicts |
| Probe: `tags` checks on a copy of the build with `field` instead of `optionLabel` in both fields | ✅ the 3 name checks fail as expected, the 2 behavior checks pass |
| Probe for races: `tags` checks 20 times, 4 runs at a time next to `make -j4 check` | ✅ 20 of 20 runs pass |
| Probe for races: CPU slowed 6 times, tag list answer 700 ms late, check timeout raised to 15 s | ✅ 3 of 3 runs pass |

### Checked without a finding
- PrimeVue `AutoComplete.vue:57-61` and `:175`: `optionLabel` sets the `aria-label` of chips and suggestions. Its other uses are render keys, default slots that both fields replace, and code for single-value fields. Selection compares the whole objects, so picking does not change.
- Second pick in the same field: the closing list can still show the same rows as the new query. It takes no pointer events (`onOverlayLeave`), so the click waits for the new list. While both lists are in the page, the row count does not match and `waitRows` waits.
- Delta spec: both MODIFIED requirements keep all sentences and scenarios of the current spec.

### Findings
None.
