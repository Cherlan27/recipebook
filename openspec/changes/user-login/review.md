# Review: user-login

## Round 1

Base `origin/main` @ 06208ad · Head 5f41484 · 2026-12-23 · Reviewer: pi/qwen4

### Summary

The change implements both specs thoroughly: every scenario of `user-auth` and `login-ui` has a test that fails without the implementation (walk-over-routes for the protection, clock- and fake-timer tests for sessions, throttle and countdown), and `make check` is green. I found no security hole in login, cookie, throttle, login log, route protection or the account command, and no weakened or loosened test. One documentation statement in arc42 contradicts the spec and the code.

### Verification

| step | result |
|---|---|
| `make check` | ✅ backend 175 passed, frontend 272 passed (22 files), openspec 8 passed |
| `trail check` | ✅ no conflicts |

### Findings

#### R1 · MINOR · `docs/arc42/adoc/08_concepts.adoc` (Authentication and Sessions, login log bullet)

The bullet says "Unknown username is not written there, because it may be a mistyped password." The user-auth spec ("Unknown username in the log") and design D11 require a warning entry for an unknown username, only without the entered value, and the code writes "Failed login: unknown username" (`backend/app/api/routes/auth.py`, proven by `test_login_log.py::test_unknown_username_is_logged_without_the_entered_value`). As written the arc42 sentence is false. When someone reads arc42 while debugging failed logins, they conclude unknown-username attempts leave no trace and misread the log. Fix: say that the entered value of an unknown username is not written, not that nothing is written.

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R2 · MINOR · `frontend/src/components/LoginDialog.vue` (`restoreFocus`, `@after-hide`)

Added by the coordinator after a browser check. After "Log in and save", when the repeated save gets a validation error, the form moves the focus to its alert, but the dialog's `after-hide` then moves it to the save button. Screen reader and keyboard users lose the error (scenario "Save fails after the login": "the form shows the error as usual"). Fix: return the focus to the save button only when the dialog was closed without a login (Escape, "Not now", the close button).

- Recommendation: fix
- Decision: fix
- Status: fixed

#### R3 · MINOR · code comments "corrections A1" to "corrections A9"

Added by the coordinator. Seven comments in `backend/` and `frontend/` point to a correction list that is not in the repository. Fix: remove the references and keep the explanation. Find them with `grep -rn "corrections A" backend frontend/src`.

- Recommendation: fix
- Decision: fix
- Status: fixed

### Nits

none

### Checked, no finding

- Scenario-to-test coverage of both specs (each scenario named in a test; tasks 11.2 and 11.3 are manual and stay open by design).
- Security: identical 401 for every failure reason, dummy hash for unknown and blocked accounts, overlong and lone-surrogate inputs rejected before hashing, token stored only as SHA-256, cookie `HttpOnly`/`SameSite=Lax`/`Secure` by configuration, protected parent router with the route walk (design D1), login log without secrets, CLI never takes passwords as arguments.
- Throttle: check and record run without an await between them, so parallel guesses cannot pass the limit (tested with six threads); eviction, reset and new waits after the wait behave as the spec says.
- Login dialog focus and keyboard: focus starts in the password field, Escape acts like "Not now", focus returns to the save button even when the save button was disabled while the dialog opened, and the failed repeated save closes the dialog and shows the form error as usual (all tested in `LoginDialog.test.ts`).
- Determinism: backend time comes from `get_now` overrides, frontend uses fake timers; no test compares two clock reads.
- Layering (ADR 0006): routers in `app/api/routes/`, models in `app/models/`, dependencies in `app/api/deps.py`.
- Docs: README, arc42 04/05/07/08/09/11, CLAUDE.md, ADR 13, docker-compose and Makefile statements match the code, except R1.
- No debug output, commented-out code or TODOs in the diff; no CI or check configuration changed.