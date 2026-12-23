# Workflow retrospectives

Changes to the development workflow (see [CONTRIBUTING.md](../CONTRIBUTING.md)),
one entry per retrospective, written by `/adjust-workflow`. *Scope* marks
whether a change is generic (a candidate for a shared workflow plugin) or
specific to this repository.

## 2026-10-26 · Issue #3 · recipe-data-model

Evidence: `workflow-log.md`, `review.md` (2 rounds), 36 commits, PR #11.
Wall time from first commit to PR was about 78 minutes. About 43 minutes of it
were avoidable: local-model attempt 17 min, second review round with fixes 12 min,
flaky-test follow-up 9 min, separate Docker worker 5 min (times from commit
times, approximate). 11 of 36 commits were log commits. Round 1 found two real
MAJOR data-safety problems; round 2 found no MAJOR.

| # | Change | File | Scope | Status |
|---|---|---|---|---|
| A1 | Style rule: simple technical English, reports ≤5 lines, findings ≤6, gate summaries ≤10 | `openspec/config.yaml`, `CONTRIBUTING.md`, `CLAUDE.md`, skills | generic | applied |
| A2 | Review round 2 is scoped to the fix commits, not a full re-review | `review-change`, `orchestrate-issue`, `CONTRIBUTING.md` | generic | applied |
| A3 | Findings: `Recommendation:` line, MINOR only with a concrete failure, ≤3 nits, gate = "approve recommendations?" | `review-change`, `orchestrate-issue` | generic | applied |
| A4 | Local model only for small changes; switch to sonnet after 10 min without commit or tick; closing a user-owned tab is a human step | `orchestrate-issue`, `CONTRIBUTING.md` | generic | applied |
| A5 | Check `docker info` before apply when tasks need Docker; apply worker does the container check itself | `orchestrate-issue`, `openspec/config.yaml` | project | applied |
| A6 | Deterministic tests rule; `make check` twice in a row after apply and fixes | `openspec/config.yaml`, `review-change`, `CONTRIBUTING.md`, `CLAUDE.md` | generic | applied |
| A7 | Commit `workflow-log.md` only at Gate 1, Gate 2, and before phase 5 | `orchestrate-issue` | generic | applied |
| A8 | Heartbeats: ack with one command, one-line answer; wait only for `worker_done,escalation,question` | `orchestrate-issue` | generic | applied |
| A9 | Leaner artifacts: short design (decisions only), one task per behavior instead of RED and GREEN tasks, proposal under one page | `openspec/config.yaml` | generic | applied |
| A10 | Shorter skill and `CLAUDE.md` workflow text (loaded into every worker) | `orchestrate-issue`, `review-change`, `CLAUDE.md` | generic | applied |
| A11 | Lower `--effort` for sonnet apply/fix workers | `orchestrate-issue` | generic | proposed, not applied: no evidence yet that quality holds; try on one issue and compare |
| A12 | Drop the coordinator's own `make check` after each phase | `orchestrate-issue` | generic | rejected: it caught the flaky test in phase 4 |
| A13 | Fix the proposal rule in `config.yaml`: `"Closes #1"` hid the rest of the line as a YAML comment, so the rule reached agents cut off. Quote such entries | `openspec/config.yaml`, `CONTRIBUTING.md` | generic | applied |

## 2026-10-26 · Issue #3 (follow-up) · tracks

| # | Change | File | Scope | Status |
|---|---|---|---|---|
| B1 | Tracks: Full, Small (3 workers, propose+apply in one session, one review round, Gate 2 only for MAJOR+), Trivial (no OpenSpec change, no review) | `CONTRIBUTING.md`, `orchestrate-issue`, `CLAUDE.md` | generic | applied; untried, review after the first few issues |
| B2 | Branch precondition accepts the `<user>/` prefix Orca adds | `orchestrate-issue` | generic | applied |
| B3 | Local model only on the Small track, with propose and apply split | `CONTRIBUTING.md`, `orchestrate-issue` | generic | applied |

## 2026-12-23 · Issue #10 · recipe-filter (also covers #18, #9, #25)

First four runs on plugin 0.5.0. Minutes are from commit times and approximate.

| Issue | Profile | Apply | Review by qwen4 (C/M/m) | Found after that review (C/M/m) | Gate 2 |
|---|---|---|---|---|---|
| #18 recipe-styling | local | 26 min | 0/0/0 | 1/0/0, human in the browser | skipped |
| #9 recipe-write-api | local | 5 min | 0/0/2 | none new, but R1 was worse than rated | skipped |
| #25 recipe-form | local | 17 min | 0/1/1 | 1/1/2, human and coordinator in the browser | held |
| #10 recipe-filter | local | 14 min | 0/0/5 | 2/3/3, coordinator (source and browser) | held |

Code map trail · #10: 4 workers, 3 fix rounds · findings judged wrong 0 · escaped defects 0 ·
recommendations accepted unchanged: no (#9 R1 skip → fix; #10 R2, R3, R5 defer/skip → fix).

Main finding: in all three issues with UI, `make check` and the review were green while a
CRITICAL defect was on the screen. With a browser script that prints PASS or FAIL, the local
model fixed rendered defects reliably.

| # | Change | Expected effect | File | Scope | Status |
|---|---|---|---|---|---|
| C1 | `make check-ui`: browser checks of the built app, required before the review of a UI change, also in CI | No CRITICAL rendered defect reaches the human acceptance | `frontend/scripts/checkUi.mjs`, `frontend/ui-checks/`, `Makefile`, `check.yml`, `openspec/config.yaml`, `CONTRIBUTING.md`, `CLAUDE.md` | generic idea, project code | applied; reintroducing three old CRITICAL causes (#25 R3, #10 R9, R10) makes 19 of 41 checks fail |
| C2 | Issues with UI use profile `mixed`; `local` for backend-only issues | The review finds logic defects such as #10 R6 and R7 | `CONTRIBUTING.md`, `CLAUDE.md`, `.claude/workflow.yaml` | generic | applied |
| C3 | Review checks: route modules hold endpoints only; compare PrimeVue defaults with the code | No structure comments on the PR; library surprises found in the review | `.claude/workflow.yaml` | project | applied |
| C4 | `make check` split into four targets; `make -j4 check` | One run takes about 9 seconds | `Makefile`, `.claude/workflow.yaml` | project | applied |
| C5 | Port check no longer looks for the word `LISTEN` (German Windows prints `ABHÖREN`) | A taken port is seen | `CONTRIBUTING.md`, `CLAUDE.md` | project | applied |
| C6 | Deploy and health check through the SSH host `pi` | The coordinator deploys after approval, without looking up the access | `.claude/workflow.yaml`, `CONTRIBUTING.md` | project | applied; health check tested, the deploy command is first used for the next deploy |

Previous changes: A6 (check twice) found no flaky test in the run of #10; keep it, a run is
cheap now. A12 (the coordinator checks itself, removal rejected) paid off again: it found
#10 R6 to R13. B1 to B3 (tracks) were removed with plugin 0.5.0.

For the plugin repo: C1 as an optional contract key for a UI check that runs before the
review, and C2 as profile guidance.
