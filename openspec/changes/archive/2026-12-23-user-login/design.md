## Context

See proposal.md for the motivation and ADR 13 for the main decision (accounts, database sessions, Argon2id, closed by default). One Uvicorn process, SQLite, a Raspberry Pi with 4 GB. The frontend uses hash routes (ADR 9) and no store (ADR 3).

## Goals / Non-Goals

**Goals:** a new API route is protected without extra work; unsaved recipe input survives an expired session.

**Non-Goals:** limits per client address. They need the proxy of #28 to be reliable.

## Decisions

**D1 – One protected parent router.** `main.py` includes the recipe, tag and session routes in one `APIRouter(dependencies=[Depends(require_user)])`; only health and login are included outside of it. A test walks over the registered routes and fails for every other route that does not answer `401`; it also asserts that known routes are in the list, so an empty walk cannot pass. Rejected: a dependency per route (easy to forget); a middleware (path matching beside the router).

**D2 – Tables.** `users`: `id`, `username`, `username_key` (unique, from the shared `search_key`), `password_hash`, `blocked` (boolean), `created_at`. `sessions`: `id`, `token_hash` (unique), `user_id` (cascade), `expires_at`. Times are naive UTC like in `Recipe`. The session query also checks `blocked`.

**D3 – Extending a session.** A request extends the session to now + 30 days and sends the cookie again only if the last extension is at least one day old. This avoids a database write per request. A login deletes expired sessions. The current time comes from a dependency (`get_now`), so tests set it.

**D4 – Cookie.** `recipebook_session`, `Path=/`, `HttpOnly`, `SameSite=Lax`, `Max-Age` 30 days. `RECIPEBOOK_SESSION_COOKIE_SECURE` (default `false`) adds `Secure`; a `true` default would break the login over HTTP at home until #28.

**D5 – Slowing down logins.** In memory, per `username_key`, also for unknown names. An attempt counts as a failure before the hash check starts and is cleared by success, so parallel guesses cannot pass the limit. At most 1000 names are kept; the oldest goes first. A restart clears the counters, which is acceptable. Rejected: a table (a write per guess); a limit per address (see Non-Goals).

**D6 – Hashing.** `argon2-cffi` defaults, in a worker thread, behind a semaphore of 2 (64 MiB each). For an unknown or blocked account a fixed dummy hash is verified, so the time does not reveal the name. A login body longer than 50 (username) or 128 (password) characters gets the normal `401`.

**D7 – Account command.** `python -m app.cli <add-user|set-password|block|unblock> <username>`, standard library `argparse` and `getpass`. It uses the application's database settings. A missing table prints "start the application once first" and exits with 1.

**D8 – 401 in the frontend.** `api/client.ts` holds the shared fetch and error code of `api/recipes.ts` and throws `UnauthenticatedError` on `401`; `api/recipes.ts` re-exports the existing error classes. Views decide: reading and deleting go to the login page, saving in the form opens the dialog. Rejected: a global redirect in the client, because it would throw away the form.

**D9 – Auth state.** `auth.ts` exports a module-level `currentUser` ref; no Pinia (ADR 3). A `beforeEach` guard loads `/api/auth/me` once. `401` leads to `/login?next=<path>`; an unreachable backend lets the page open, which then shows its own hint. `next` is used only if it starts with a single `/`; `expired=1` shows the notice.

**D10 – Logout with unsaved input.** The header first navigates to `/login`, so the existing "Discard your changes?" question of the form applies. Only if the navigation happened, it sends the logout. If that fails, it goes back and shows a toast; the user stays logged in. The guard therefore does not redirect logged-in users away from `/login`.

**D11 – Login log.** The login route writes to the `uvicorn.error` logger, the only one that reaches the container log: info for a success, warning for a failure and for the start of a wait. It logs the stored username, never the entered one. Client addresses are left to #28, because they are only reliable behind the proxy. Rejected: an entry per `429`, because an attacker could fill the SD card.

## Risks / Trade-offs

- [Someone who knows a username can keep its login slowed down] → running sessions are not affected; limits per address come with #28.
- [Nobody has an account after the upgrade] → README describes creating the first account as part of the deploy.
- [The test fixture change hides missing protection] → D1 walk uses a client without a session.

## Migration Plan

Deploy as usual; the migration only adds tables (backup first, ADR 8). Then run `docker compose exec recipebook python -m app.cli add-user <name>`. Rollback: previous release with the backup copy, as in the README.
