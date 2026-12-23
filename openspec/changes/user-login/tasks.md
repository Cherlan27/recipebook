Every task is test first: write the failing test (pytest with `TestClient`, Vitest with `mountWithPrimeVue` and mocked `fetch`), then the minimal code, then refactor. Tests set the time through `get_now` or fake timers and never sleep. No task before group 10 needs a running server or Docker. ADR 13 is already written. The mockups in `docs/design/issue-5-login/` (README, pages, `login.css`) are the reference for texts, layout and states.

## 1. Data model

- [x] 1.1 Models `User` and `Session` with an Alembic revision (design D2); the username key uses the shared `search_key`; the drift test stays green. Scenario "Upgrade of a database with recipes".

## 2. Passwords and accounts

- [x] 2.1 Add `argon2-cffi` with `uv add`. Password module: hash, verify, dummy hash, worker thread and semaphore of 2 (design D6); a test shows that at most two hashes run at the same time.
- [x] 2.2 `app/cli.py` (design D7): scenarios "Add an account" (account stored, exit code 0), "Username already used", "Invalid password input", "Unknown account"; a missing table gives the message from D7.

## 3. Login and sessions

- [x] 3.1 `POST /api/auth/login` and `GET /api/auth/me`: scenarios "Correct login", "Secure cookie by configuration", "Current user", "Database content", "Same answer for every reason", "Unknown username also costs a password check" (design D4, D6).
- [x] 3.2 `require_user` with `get_now` (design D3): scenarios "Unknown session token", "Expired session", "Use extends the session", "No write on every request", "Login removes expired sessions".
- [x] 3.3 `POST /api/auth/logout`: scenario "Token does not work after logout".
- [x] 3.4 Command and sessions together: scenarios "New password ends sessions", "Block and unblock", and the login part of "Add an account".

## 4. Slow down logins

- [x] 4.1 Throttle module (design D5): scenarios "Sixth attempt has to wait", "Login after the wait", "Failure after the wait", "Count resets after 15 minutes", "Unknown username is slowed down too", "Other accounts are not affected"; tests for the limit of 1000 names and for parallel attempts that are counted before the hash check.
- [x] 4.2 Login log (design D11), tested with `caplog`: scenarios "Successful and failed login in the log", "Unknown username in the log", "Start of a wait in the log".

## 5. Protect the API

- [x] 5.1 Protected parent router (design D1). The `client` fixture gets a session through the database, a new `anonymous_client` has none; existing API tests change only their fixture, not their expectations. Scenarios "Request without a session" (walk over all registered routes), "Write without a session changes nothing", "Health stays public", "Shared recipe book".
- [x] 5.2 Scenarios "Default configuration" and "Switched on for development": setting `RECIPEBOOK_API_DOCS` (default off), switched on in `make backend`.

## 6. Frontend API and state

- [x] 6.1 `api/client.ts` with `UnauthenticatedError`, used by `api/recipes.ts`, which re-exports its error classes; its existing tests stay unchanged and green (design D8). `api/auth.ts`: login (with the seconds of `Retry-After`), logout, current user.
- [x] 6.2 `auth.ts` and the router guard (design D9): scenarios "Deep link without a session", "Filters survive the login", "Foreign address is ignored", "Backend unreachable at the start".

## 7. Login page

- [x] 7.1 `components/LoginForm.vue` (used by page and dialog) and `views/LoginView.vue`: scenarios "Successful login", "Empty fields", "Wrong credentials", "Server not reachable", "Login is running", "Show the password".
- [x] 7.2 Scenario "Too many attempts" with fake timers; the timer stops when the form is removed.
- [x] 7.3 Styles from `login.css` into `style.css`, using the existing tokens.

## 8. Header and logout

- [x] 8.1 `components/AppHeader.vue` in `App.vue`: scenario "Header content"; the full username is in the `title`.
- [x] 8.2 Scenarios "Logout", "Logout with unsaved input", "Logout fails" (design D10). A `401` on logout counts as logged out.

## 9. Expired session

- [x] 9.1 Scenarios "Session expired on a page" and "Session expired on delete" in the overview, the detail view and the loading of the form.
- [x] 9.2 `components/LoginDialog.vue` with PrimeVue `Dialog`: scenarios "Log in and save", "Wrong password in the dialog", "Not now", "Keyboard in the dialog", "Save fails after the login"; saving a new recipe and an existing one.

## 10. Documentation and configuration

- [x] 10.1 README: create the first account after the deploy, manage accounts, find failed logins in the container log, new environment variables; the note "no authentication" changes to "login, but no TLS yet (#28)". `docker-compose.yml` names `RECIPEBOOK_SESSION_COOKIE_SECURE: "false"` with a comment on #28.
- [x] 10.2 arc42 chapter 05: auth routes, protected router, account command, new tables, new frontend modules. `CLAUDE.md`: the same in the architecture section, and that new routes go into the protected router.

## 11. Verification

- [x] 11.1 Run `make check`; it passes twice in a row.
- [ ] 11.2 Manual: scenario "Manual acceptance of the login against the mockups" (product owner, before merge).
- [ ] 11.3 Manual: scenario "Command in the container on the Raspberry Pi" (deployment check).
