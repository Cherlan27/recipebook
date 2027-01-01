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

## 2026-12-23 · Issue #33 · week-calendar

Profile mixed · code map trail · 80 min (apply start to PR) · 3 workers · 2 review rounds (the second by the coordinator) · Gate 2 held ·
findings C/M/m 0/9/9 · findings judged wrong 0 · escaped defects 0 (on the day of the merge) ·
recommendations accepted unchanged yes

Apply by qwen4 took 37 min, the review by claude/opus 5 min, the fixes by qwen4 15, 8 and 2 min
(from commit times and terminal times, approximate). Round 1 found 7 MAJOR and 7 MINOR while `make check`
and `make check-ui` were green. After the fixes the coordinator found 2 MAJOR and 2 MINOR more
(R15 to R18), by reading the diff, short browser probes and screenshots; R15 and R16 were new
bugs made by the fixes. The context of qwen4 (262k tokens) overflowed twice.

| # | Change | Expected effect | File | Scope | Status |
|---|---|---|---|---|---|
| D1 | After the fix of a CRITICAL or MAJOR finding a fresh reviewer checks the fix commits (brings back round 2, dropped in 0.5.0, but scoped and conditional) | New bugs from fixes are found before the PR; about 5 min more | `CONTRIBUTING.md`, `CLAUDE.md`; plugin `orchestrate-issue`, `review-change` | generic | applied |
| D2 | Large changes on a local model run in parts with a fresh worker and a checked notes file; a fresh worker per fix round. Rejected: compacting earlier, because pi checks its limit only when a run ends, and its own summary was wrong both times | No context overflow; wrong assumptions are seen between parts | `openspec/config.yaml`, `CONTRIBUTING.md`, `CLAUDE.md`; plugin | generic | applied |
| D3 | Only a marker line ends a phase; the pi extension no longer reports `done` before a retry or a compaction | No false "finished" | `CONTRIBUTING.md`; plugin `orchestrate-issue`, `pi-hc-status.ts` | generic | applied |
| D4 | A task compares every open dialog and state with its mockup | No layout finding such as R6 and R18 in the review | `openspec/config.yaml` | project | applied |
| D5 | Review check: what outlives a view (requests, timers, toast actions, module variables) | Defects such as R8, R15 and R16 are found in round 1 | `.claude/workflow.yaml` | project | applied |
| D6 | The deploy command keeps the running image for a rollback; the coordinator forgot it for this deploy | A rollback needs no build | `.claude/workflow.yaml`, `CONTRIBUTING.md` | project | applied; first used at the next deploy |
| D7 | PowerShell steps to try a branch, in the order that worked; the coordinator had given Git Bash commands in the wrong order | The product owner can start at the first try | `CONTRIBUTING.md` | project | applied |

Previous changes: C1 (`make check-ui`) had its expected effect, no CRITICAL defect reached the
acceptance, but it checks only what it is told to (D4). C2 (`mixed` for UI) clearly paid off. C3 and
C5 worked. C4: one run takes about 20 seconds now, not 9. C6 worked, except for the rollback
image (D6). Code map: `trail status` estimates about 10 tokens saved this week, and
`trail check` gave one false conflict and no true one; compare with a run on `none` before the next decision.
