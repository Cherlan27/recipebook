# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Recipebook: a recipe management app. Monorepo with a FastAPI backend (`backend/`) and a Vue 3 + TypeScript frontend (`frontend/`), sharing a SQLite database.

## Commands

Run from the repo root (`Makefile` orchestrates both sides):

```
make backend   # cd backend && uv run uvicorn app.main:app --reload   (http://localhost:8000)
make frontend  # cd frontend && npm run dev                           (http://localhost:5173)
make dev       # both, in parallel
make check     # backend tests, frontend tests, type-checked build, openspec validate --strict (also run in CI); `make -j4 check` runs the parts in parallel
make check-ui  # browser checks of the built app (frontend/ui-checks/, own port and database, also run in CI)
make check-proxy  # checks of the real deployment containers through the proxy (needs Docker, also run in CI)
```

Backend tests:
```
cd backend && uv run pytest
cd backend && uv run pytest tests/test_health.py::test_health_returns_200_ok  # single test
```

Frontend tests:
```
cd frontend && npm test          # vitest run
cd frontend && npm run build     # vue-tsc -b && vite build (also type-checks)
```

Backend dependencies are managed with `uv` (`uv add <pkg>`, `uv add --dev <pkg>`), not pip. Frontend with npm.

`make` is not native on Windows — requires Git Bash/MinGW.

## Architecture

**Backend (`backend/app/`)** is layered on purpose (see `docs/adr/0006-layered-backend-structure.md`), even though it currently only has one endpoint:
- `app/api/routes/` — FastAPI routers (one module per resource, e.g. `health.py`, `auth.py`); parsing and query logic of a route lives next to it in `app/api/` (e.g. `recipe_filters.py`)
- `app/api/deps.py` — `require_user` (the session dependency behind every protected route) and `get_now` (the current time as a dependency, so tests set it)
- `app/auth/` — password hashing (Argon2id, `passwords.py`), session tokens and the session cookie (`sessions.py`), and the in-memory throttle of failed logins (`throttle.py`)
- `app/cli.py` — the operator commands (`python -m app.cli add-user|set-password|block|unblock <username>` and `import-recipes <file> [--write]`, the one-time import of a recipe collection, issue #48), run inside the container
- `app/core/config.py` — `pydantic-settings`-based `Settings`, exported as a singleton `settings`; env vars use the `RECIPEBOOK_` prefix; `upload_path` (default `backend/data/photos`) is where the recipe photo files live (ADR-17)
- `app/photos/` — the recipe photo (ADR-17): `images.py` turns upload bytes into the two stored JPEG versions (Pillow, pixel limit from the header, EXIF rotation, no metadata), `storage.py` writes and deletes the files under `upload_path` and checks the folder at startup
- `app/db/session.py` — async SQLAlchemy engine/session (SQLite via `aiosqlite`, driver URL `sqlite+aiosqlite:///...`). The engine enables `PRAGMA foreign_keys=ON` on every connection (`create_engine_with_foreign_keys`). `init_db()` is called from the FastAPI `lifespan` in `app/main.py`: it creates the data directory and runs the schema migrations in a worker thread, which is also what creates the `.db` file (`create_async_engine` alone does not).
- `app/db/migrate.py` — synchronous `run_migrations()` (Alembic, `sqlite://` driver, see `docs/adr/0008-alembic-migrations-at-startup.md`): copies an existing database with pending migrations to `<name>.bak-<revision>` first, upgrades to head, and turns any failure into a `RuntimeError` that aborts startup; on every start it also aborts if `PRAGMA foreign_key_check` reports violations
- `app/db/migrations/` — Alembic environment (`env.py`) and revisions (`versions/`); create one with `cd backend && uv run alembic revision --autogenerate -m "..."`, review it, and commit it with the model change (a drift test fails otherwise). The migration connection deliberately has foreign keys off.
- `app/db/base.py` — SQLAlchemy `DeclarativeBase` with the constraint naming convention
- `app/models/` — SQLAlchemy models: `Recipe`, `recipe_tags` (`recipe.py`), `Tag` (`tag.py`), `User` (`user.py`), `Session` (`session.py`) and `PlannedRecipe` (`planned_recipe.py`, the calendar entry of the week calendar, ADR-15); import new models in `app/models/__init__.py` so `Base.metadata` is complete
- `app/schemas/` — Pydantic response schemas (`RecipeListItem`, `RecipeDetail`, in `recipe.py`); routes return these, never the ORM models
- `app/main.py` — wires the FastAPI app, CORS middleware, and routers together

Routes are added to `app/main.py` via `app.include_router(...)`; new endpoint modules go under `app/api/routes/`. New routes belong into the protected router in `main.py` (one `APIRouter` with `Depends(require_user)` that carries the recipe, tag and session routes); only `health` and `POST /api/auth/login` are included outside it, so a new route is protected without extra work (design D1, ADR-13). The API documentation (`/docs`, `/redoc`, `/openapi.json`) is off unless `RECIPEBOOK_API_DOCS` is set; `make backend` sets it.

**Frontend (`frontend/`)** is a standard Vite + Vue 3 + TypeScript scaffold. Components use the Composition API (`<script setup lang="ts">`), not the Options API. No state management library (e.g. Pinia) is set up yet — add one only when a feature needs state shared across components.

**Database**: SQLite file at `backend/data/app.db`, auto-created and migrated to the latest schema on backend startup, git-ignored (as are the `app.db.bak-*` copies made before a migration and the `data/photos/` folder of the recipe photos).

## Conventions (from `openspec/config.yaml`)

- All artifacts, documentation, and code comments are written in English.
- Test-Driven Development: write a failing test first, minimal code to pass, then refactor. Backend tests use `pytest` + FastAPI's `TestClient`; frontend tests use Vitest.
- Architecture decisions require an ADR in `docs/adr/` (Status/Context/Decision/Consequences, status "Accepted") *before* the decision is implemented, and the corresponding `docs/arc42/adoc/` sections must be updated to match.

## Workflow

Full workflow: `CONTRIBUTING.md`. Project contract: `.claude/workflow.yaml`. Rules agents need most:

- One issue = one OpenSpec change = one worktree and branch (`issue-<number>-<short-name>`, under `../recipebook-worktrees/`) = one PR with `Closes #<issue>`. Never develop in the main checkout. Docs-only changes need no OpenSpec change.
- Mockups for UI issues live under `docs/design/<issue-folder>/`; run `/ux-review` on them during refinement, before propose.
- A coordinator (`/agent-workflow:orchestrate-issue <issue> [--profile cloud|local|mixed]`) runs in herdr in the main checkout, writes the proposal, and starts one worker per phase (apply, review, fix) with the profile's agent and model. It stops for a human after propose, after a review with a CRITICAL/MAJOR finding or a judgment call, and before merge/deploy. As a worker, do only your phase and end with one `DONE:`, `BLOCKED:` or `QUESTION:` line.
- Every change to the UI adds its checks to `frontend/ui-checks/` and passes `make check-ui` before the review starts. Unit tests do not see layout, colors, focus or view reuse.
- Changes to the deployment (compose, Caddyfile, proxy behavior) pass `make check-proxy` before the review; it starts the real containers under their own project name and removes them after the run.
- Issues with UI use `--profile mixed` (or `cloud`), so that a stronger model reviews them; backend-only issues can use `local`.
- When the cloud models are at their token limit, use `--profile local` (pi with `qwen4` on llama.cpp) or `--profile mixed` (local apply and fix, cloud review).
- A phase is done when `make check` passes (twice in a row after apply and fixes). Tick a task only after its test or command passed in your session. Tests must be deterministic (no equality of two clock reads).
- Never delete, skip, or loosen a test, or weaken the check, to make it pass. If you are blocked or a test looks wrong, stop and report it; do not work around it.
- A large change on a local model runs in parts, each with a fresh worker and a notes file; every fix round gets a fresh worker; after the fix of a CRITICAL/MAJOR finding a fresh reviewer checks the fix commits (`CONTRIBUTING.md`).
- Review (`review-change`) writes findings to `openspec/changes/<change>/review.md` and changes no code; fixes implement only findings with `Decision: fix`.
- Archive the change on the branch before merging.
- A fresh worktree needs `uv sync --directory backend && npm ci --prefix frontend && trail build`.
- Dev servers use fixed ports `8000` and `5173`; do not start them if another worktree has them (`netstat -ano | grep -E ':(8000|5173) +[^ ]+:0 '`).
- Never edit generated OpenSpec skills/commands in `.claude/` or `.opencode/`; put project rules in `openspec/config.yaml`.
- Style: simple technical English, short sentences, no filler. Reports at most 5 lines.
- After a shipped issue, `/agent-workflow:adjust-workflow <issue>` records workflow changes in `docs/workflow-retros.md`.

## Documentation

- Contribution workflow: `CONTRIBUTING.md`
- Architecture (arc42): `docs/arc42/adoc/` (source files) — see especially `04_solution_strategy.adoc`, `05_building_block_view.adoc`, `09_architecture_decisions.adoc`
- Architecture Decision Records: `docs/adr/`
- This project uses [OpenSpec](https://github.com/Fission-AI/OpenSpec) for spec-driven change planning: active work lives under `openspec/changes/`, completed changes are archived under `openspec/changes/archive/`, and current capability specs live under `openspec/specs/`.
