# Review: ux-review-skill

## Round 1

Base `origin/main` @ a7ab725 · Head 9035287 · 2026-12-22 · Reviewer: claude/opus

### Summary
The screenshot command, its tests, the skill and the ADR/arc42 updates match the spec and design. No CRITICAL or MAJOR finding; one MINOR gap in the skill text. The fresh-clone scenario still needs the CI run of the PR, and the review/apply scenarios are deferred to the run on #18, as the spec says.

### Verification
| step | result |
|---|---|
| `make check` (one run) | ✅ 69 backend tests, 39 frontend tests, build, 7 OpenSpec items |
| `trail check` | ✅ no conflicts (0 learnings) |
| screenshot run on the #18 mockups | ✅ 6 page files, `detail-390-tab-2.png`, `detail-768-tab-2.png`, none for 1280; the 390 tab image shows the Steps panel |
| missing folder, empty folder, no argument | ✅ clear message, exit code 1 |
| script tests with an empty `PLAYWRIGHT_BROWSERS_PATH` | ✅ 6 passed, no browser needed |
| Playwright 1.66.1 in the lock file | ✅ no install script, so `npm ci` downloads no browser |

### Findings

#### R1 · MINOR · `.claude/skills/ux-review/SKILL.md:29`
The skill does not say how to treat findings that an earlier apply already handled.
When a finished review has one `skip` finding, the next review asks before replacing the file, because `skip` never gets an `Outcome:` line.
When the human later changes a `skip` to `adopt` and applies again, "implement only the findings with `Decision: adopt`" also covers findings that are already done.
Proof: read of line 29 against the Apply steps 2 and 4; not run.
Fix: ask only if an `adopt` finding has no `Outcome:`; let apply pass over findings that have one.

- Recommendation: skip — the first case costs one question, the second is visible in the diff
- Decision: pending
- Status: open

### Nits
- N1 · `frontend/scripts/screenshot.mjs:2` — says `npx playwright install chromium`; from the repo root this does not use the pinned version. `SKILL.md` has the right form with `--prefix frontend`. Same in ADR 0010 and arc42 chapter 09.
