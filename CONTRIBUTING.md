# Contributing

How changes are made in this repository, by humans and by coding agents alike.

The project-wide rules (English for all artifacts, Test-Driven Development, an
accepted ADR plus updated arc42 docs before any architecture decision) live in
[`openspec/config.yaml`](openspec/config.yaml) and are summarized in
[`CLAUDE.md`](CLAUDE.md). The project contract for the agent-workflow plugin is
[`.claude/workflow.yaml`](.claude/workflow.yaml). This document describes the
workflow around them.

## One issue, one change, one branch

Every piece of work starts from a GitHub issue and maps one-to-one onto:

- an **OpenSpec change** under `openspec/changes/<change-name>/`,
- a **git worktree** and **branch** sharing one name, `issue-<number>-<short-name>`,
  e.g. `issue-3-recipe-model`,
- a **pull request** that says `Closes #<issue>`.

Docs-only changes do not need the coordinator: branch, `make check`, PR.
Issues labelled `refinement needed` are refined first: open questions answered,
acceptance criteria and Definition of Done verifiable.
For UI issues, mockups live under `docs/design/<issue-folder>/`; run `/ux-review` on them
during refinement, before propose.

Commit messages follow the Conventional Commits style used in the history
(`feat:`, `fix:`, `docs:`, `chore:`, …).

## Workspace layout

- The **main checkout stays on `main`**. Nothing is developed there; it is used
  to pull, compare, look things up, and run the coordinator.
- Each issue is worked on in **its own worktree** under `../recipebook-worktrees/`,
  branched from `origin/main`. The coordinator creates it; by hand:
  `git worktree add ../recipebook-worktrees/issue-3-recipe-model -b issue-3-recipe-model origin/main`.
- A fresh worktree has no `.venv`, no `node_modules` and no code map. Install
  them before running anything:

  ```
  uv sync --directory backend && npm ci --prefix frontend && trail build
  ```

## Lifecycle of a change

A coordinator (`/agent-workflow:orchestrate-issue <issue> [--profile <name>]`)
runs in a herdr terminal in the main checkout. It writes the proposal with you and
starts one worker per later phase, with the agent and model of the profile. The
reviewer is a fresh session, never the one that wrote the code.

| # | Phase | What happens | Who |
|---|---|---|---|
| 1 | **Propose** | Proposal (`Closes #<issue>`), delta specs, tasks; `design.md` only for real decisions. If the change involves an architecture decision, the ADR in `docs/adr/` and the `docs/arc42/adoc/` updates are written here, *before* implementation. | coordinator, with you |
| | ⏸ **Gate 1** | You approve the proposal. | human |
| 2 | **Apply** | Task by task, red → green → refactor, until `make check` passes twice in a row. A large change on a local model runs in parts, see below. | worker |
| 3 | **Review** | `review-change`: checks the branch against `main` for spec conformance, test evidence, project rules, correctness, security, and deployment impact. Writes numbered findings to `openspec/changes/<change>/review.md`, changes no code. | worker (fresh) |
| | ⏸ **Gate 2** | Only for a CRITICAL or MAJOR finding or a `Recommendation: decide` (no default). Otherwise the recommendations are applied and shown in one line. | human |
| 4 | **Fixes** | Only if a finding has `Decision: fix`. Implements it (TDD where behavior changes), marks it `Status: fixed`, runs `make check` twice. After the fix of a CRITICAL or MAJOR finding, a fresh reviewer checks the fix commits. | worker |
| 5 | **Archive & PR** | `openspec archive` on the branch, PR against `main` with `Closes #<issue>`. | coordinator |
| | ⏸ **Gate 3** | You approve the merge (merge commit) and, separately, the deployment to the Pi. If only MINOR findings were fixed, you may ask for a review of the fix commits first. | human |

**Profiles** (`profiles` in `.claude/workflow.yaml`):

| Profile | Apply | Review | Fix | When |
|---|---|---|---|---|
| `cloud` (default) | `claude` · `sonnet` | `claude` · `opus` | `claude` · `sonnet` | normal case |
| `local` | `pi` · `qwen4` | `pi` · `qwen4` | `pi` · `qwen4` | backend-only issues, or cloud tokens at their limit; llama.cpp must serve `qwen4` on port 8080 |
| `mixed` | `pi` · `qwen4` | `claude` · `opus` | `pi` · `qwen4` | issues with UI; save cloud tokens, keep an independent review |

**Parts** – a local model loses facts when its context is full. If it applies a change with
more than about 25 tasks, `tasks.md` cuts the groups into parts of at most 15 tasks. Each
part gets a fresh worker. At the end of a part the worker commits and writes at most 40
lines to `../recipebook-worktrees/.aw/issue-<n>-notes.md`: done, decisions and functions the
next part needs, traps, next step. The coordinator checks the notes and the diff before
the next part starts. Every fix round gets a fresh worker too. Only a `DONE:`, `BLOCKED:`
or `QUESTION:` line ends a phase, not the terminal status.

**Verification** – `make check` runs the backend tests, the frontend tests,
the type-checked frontend build, and `openspec validate --all --strict`. It
must pass twice in a row at the end of apply and fixes (the second run catches
flaky tests), and GitHub Actions runs it on every pull request
(`.github/workflows/check.yml`). `make -j4 check` runs the four parts in parallel.

**Browser checks** – `make check-ui` builds the frontend, serves it as in the container
on a free port with a temporary, seeded database, and runs `frontend/ui-checks/*.check.mjs`
in Chromium (about 20 seconds). It is required for every change to the UI, before the review:
unit tests do not see layout, colors, focus or a view that is re-created. An issue adds
checks for its own scenarios; a rendered defect gets a check that fails first. Checks run
logged in as a test account, each with its own session; the `user` option picks another
account (`null`: not logged in) and `consoleErrors` (a regex) lists the console errors the
check expects. Unit tests and browser checks start on 23 December 2026, 12:00 local time,
and the clock ticks on (`frontend/scripts/startClock.mjs`), so the Christmas greeting does
not cover the app; the `date` option of a check sets another start. Screenshots at 390, 768 and 1280 px land in `frontend/.ux-review/ui-checks/`.
Once per machine: `npx --prefix frontend playwright install chromium`. The checks do not
replace your acceptance against the mockups before the merge.

**Proxy checks** – `make check-proxy` starts the real deployment containers under their own
compose project (`recipebook-check`) and checks the proxy behavior: the HTTPS redirect, the
security headers and HSTS, the request-size limit, the loopback-only application port (read
from the real `docker-compose.yml`), the login limit behind the proxy and a missing public
name. It needs Docker, prints one `PASS`/`FAIL` line per check, removes its containers,
networks and volumes after every run, and CI runs it as its own job. Changes to the
deployment pass it before the review, like the UI checks do for the interface.

**Test integrity** – `make check` also passes once before any code change
(baseline). A pass only counts if the tests still test the behavior: deleting,
skipping, or loosening a test, or weakening the check, fails the phase. The
coordinator checks every result itself; a worker's report is a pointer, not proof.

**Blocked means stop** – a worker that is blocked (tool missing, environment
down, task unclear) stops and reports; it does not work around the blocker.
Dialogs (folder trust, permissions) are answered by you, never by the
coordinator. A phase that runs longer than `limits.phase_minutes` is checked
and, if stuck, handed to you.

**Code map** – `code_map: trail` is set: workers find code with the Trail Code
CLI (`trail ask`, `trail skeleton`, `trail callers`) before reading whole files,
and the reviewer runs `trail check` against `.trail/learnings/`. Learnings hold
code facts only; workflow rules stay in this file, `openspec/config.yaml`, and
`CLAUDE.md`. Changed learnings are reviewed like docs.

**Style** – workflow artifacts, agent reports, and review findings use simple
technical English: short sentences, no filler. Reports are at most 5 lines,
findings at most 6, gate summaries at most 10. The coordinator talks to the
human in the human's language.

Changes that affect packaging or deployment are additionally verified on the
Raspberry Pi from the branch (see the deployment section in the
[README](README.md)).

**Archive before merge** – `openspec archive` syncs the delta specs into
`openspec/specs/` and moves the change to `openspec/changes/archive/` on the
branch, so `main` never holds a finished-but-unarchived change. The archived
change keeps `review.md` as the record of the review.

**After the merge** – deploy on the Pi with `git pull && docker compose up -d --build`,
then `docker compose up -d --no-deps --force-recreate caddy` so that Caddy loads a
changed `Caddyfile`. Before the build, the deploy command keeps the image that runs as
`recipebook-recipebook:before-<new commit>`, for a rollback.
With an SSH host `pi` in `~/.ssh/config`, the coordinator runs `deploy.command` and
`deploy.health_check` from `.claude/workflow.yaml` after your approval.
The coordinator deletes the worktree and the branch (locally and on GitHub).

**Retrospective** – the workflow itself is still being tuned. After each
issue, `/agent-workflow:adjust-workflow <issue>` reads the history, the review,
the PR and the herdr terminals, proposes small fixes to the workflow files, and
records the approved ones in [`docs/workflow-retros.md`](docs/workflow-retros.md),
each marked *generic* or *project-specific*. Workflow changes go through a PR
like any other change.

## Trying a branch before the merge

In PowerShell, with no other dev server on the ports 8000 and 5173. Window 1, the backend
(its first start creates the database, so start it before you add an account):

```powershell
cd D:\Projects\Recipiebook\recipebook-worktrees\<worktree>\backend
uv run uvicorn app.main:app --reload
```

Window 2, after `Application startup complete`. The password needs at least 12 characters:

```powershell
cd D:\Projects\Recipiebook\recipebook-worktrees\<worktree>\backend
uv run python -m app.cli add-user <name>
cd ..\frontend
npm run dev
```

Open http://localhost:5173. A new worktree has an empty database: create two or three
recipes first. Afterwards stop both with `Ctrl+C` and leave the folder in both windows;
Windows does not delete a folder in use.

## Running the coordinator

Start Claude Code in a herdr terminal in the main checkout and run, for example,
`/agent-workflow:orchestrate-issue 18` (add `--profile local` or `--profile mixed`
if needed). Workers appear as terminals `aw-<issue>-<phase>`; watch or take one
over with `hc attach aw-<issue>-<phase>` (`ctrl+\` detaches). `hc ls` shows all
of them. Workers run one at a time.

## Adapting OpenSpec

The OpenSpec skills and commands in `.claude/` and `.opencode/` are generated
by `openspec init`/`openspec update` and are overwritten on every update — do
not edit them. Project-specific behavior goes into
[`openspec/config.yaml`](openspec/config.yaml): `rules` per artifact
(proposal, specs, design, tasks) and `operations.*.guidance` for apply and
archive. Quote YAML entries that contain `": "` or `" #"` (the rest of the line is dropped as a comment) — otherwise OpenSpec cannot
parse the file and silently ignores all of it. Check with
`openspec instructions tasks --change <name> --json` that the rules arrive.

## Working in parallel

- **Dev server ports are shared.** `make dev` binds `8000` (backend) and `5173`
  (frontend) in every worktree, and CORS only allows `http://localhost:5173`.
  Run dev servers in one worktree at a time;
  `netstat -ano | grep -E ':(8000|5173) +[^ ]+:0 '` shows whether a port is
  taken. Test suites need no ports and can run anywhere.
- **Each worktree has its own database.** `backend/data/app.db` is git-ignored,
  so schema changes and test data in one worktree do not affect another.
- **Respect issue dependencies.** Issues list what they block and what blocks
  them; do not start blocked work in parallel just because a worktree is cheap.
