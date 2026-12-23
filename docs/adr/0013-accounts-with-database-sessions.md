# 13. Own accounts with sessions in the database

Date: 2026-12-23

## Status

Accepted

## Context

Everyone in the home network can read and change all recipes (ADR-7). Issue #28 will make the app reachable from the internet, so it needs a login first. Authentication must run on the owner's hardware without an external identity provider. The app is one Uvicorn process with SQLite on a Raspberry Pi with 4 GB of memory. The household shares one recipe book.

## Decision

- **Accounts:** each person has an own account; everyone who is logged in reads and edits the same recipes. There are no roles. Accounts are managed with a command inside the container; there is no registration.
- **Sessions:** login creates a random 256-bit token. The browser gets it in a cookie (`HttpOnly`, `SameSite=Lax`, `Secure` by configuration); the database stores only its SHA-256 hash. A session lasts 30 days and is extended by use.
- **Passwords:** hashed with Argon2id (`argon2-cffi`, library defaults). At most two hashes are computed at the same time.
- **Closed by default:** every API route needs a session except `/health` and `POST /api/auth/login`. A test walks over all registered routes, so a new route cannot be left open by accident. The API documentation is off unless it is switched on.

## Consequences

- Logout, a new password and blocking an account end sessions at once, because every request reads the session from the database.
- `argon2-cffi` is a new production dependency; it ships wheels for `linux/arm64`.
- One Argon2 hash needs 64 MiB. The limit of two protects the Pi from many parallel logins.
- `SameSite=Lax` is the protection against cross-site requests, because every write uses POST, PUT or DELETE. No separate CSRF token.
- After the upgrade nobody can use the app until the first account is created on the Pi.
- Until #28 the home network uses HTTP, so the password and the cookie are not encrypted in transit there.
- Rejected: **JWT**, because a blocked account stays valid until the token expires. **Basic auth in the proxy**, because it has no login page and no clean logout. **One shared account**, because a password change logs everybody out. **Recipes per person**, because every recipe would need an owner and sharing rules.
- Rejected: **scrypt from the standard library**. It saves the dependency but leaves parameters, encoding and rehashing to own code.
