## Why

Everyone who reaches the app can read, change and delete all recipes. That is acceptable at home, but not for the public access planned in #28. Each person gets an own account; everyone who is logged in shares one recipe book. Closes #5.

## What Changes

- **BREAKING (API):** every API endpoint except `/health` and `POST /api/auth/login` answers `401` without a valid session, also `/api/tags` and future endpoints.
- New endpoints `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`. The issue names them without the `/api` prefix; they follow the existing routes.
- Two new tables, `users` and `sessions`. Recipes stay unchanged.
- Failed logins are slowed down: after 5 failures in a row for a username, 30 seconds wait.
- Logins and failed logins are written to the container log, without secrets.
- A command in the container adds accounts, sets passwords, blocks and unblocks accounts.
- `/docs`, `/redoc` and `/openapi.json` are off unless switched on; `make backend` switches them on.
- Login page, a header with username and "Log out", return to the wanted page after login, and a login dialog in the recipe form that keeps unsaved input.
- Look and texts follow the approved mockups in `docs/design/issue-5-login/`.

Not included: registration, password reset by email, roles, two-factor login, recipes per person, HTTPS and public access (#28).

## Capabilities

### New Capabilities
- `user-auth`: accounts, sessions, protection of the API, slowed-down logins, login log, account command.
- `login-ui`: login page, header, handling of an expired session in the user interface.

### Modified Capabilities
- none

## Impact

- `backend/app`: new models, auth routes, session dependency, password and throttle modules, `cli.py`, `core/config.py`, `main.py`, one Alembic revision. New dependency `argon2-cffi`.
- `frontend/src`: shared API client, auth API and state, router guard, `LoginView`, `LoginForm`, `LoginDialog`, `AppHeader`, `App.vue`, all three recipe views.
- Tests: the shared `client` fixture becomes a logged-in client.
- `Makefile`, `docker-compose.yml`, README (accounts), ADR 13, arc42.
- **Deploy:** after the upgrade the app is locked until the first account is created on the Pi.
