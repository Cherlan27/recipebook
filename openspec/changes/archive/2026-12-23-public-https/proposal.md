## Why

The app runs in the home network over HTTP only. Its users want their recipes outside the home too, and passwords must not travel unencrypted. The login (ADR-13) is live, so the app can now be opened to the internet. Closes #28.

## What Changes

- Caddy runs as a second container in `docker-compose.yml`. It gets and renews the TLS certificate, redirects HTTP to HTTPS, rejects large requests and forwards to the app.
- The public name comes from `.env` on the device, not from the repository. A free DuckDNS name is used; the router keeps its IPv4 address up to date.
- **BREAKING**: port 8090 is no longer reachable from the home network. It stays bound to the loopback address of the Pi, for the health check and for emergency access through an SSH tunnel.
- The app sends security headers (CSP, `nosniff`, no framing, HSTS when it runs behind HTTPS).
- Failed logins are also limited per client address. The app takes client addresses only from its own proxy.
- The deployment sets the `Secure` cookie and allows no CORS origin.
- `make check-proxy` starts the real containers and checks the proxy behavior; CI runs it.
- The README covers DuckDNS, router, updates and backups outside the SD card.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `deployment`: public HTTPS access through the proxy, security headers, no CORS origin; port 8090 closed in the home network.
- `user-auth`: limit of failed logins per client address.

## Impact

- New: `Caddyfile`, `.env.example`, `docker-compose.check.yml`, a check script, ADR 16. Changed: `docker-compose.yml`, `backend/app/main.py`, `backend/app/auth/throttle.py`, login route, `Makefile`, CI, README, arc42.
- New image `caddy:2-alpine`. No new Python or npm dependency, no database migration.
- The deploy fails before it stops anything if the public name is not set in `.env`.
- Between the deploy and the open router ports the app is reachable only through an SSH tunnel.
