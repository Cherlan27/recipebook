## Context

Raspberry Pi behind a home router with a public IPv4 address. Ports 80 and 443 are free on the Pi; other services run there with host networking. The app is one Uvicorn process with in-memory login counters.

## Decisions

**D1 Caddy in its own container.** It handles certificates, renewal and the redirect without extra tools. `admin off`, all capabilities dropped except `NET_BIND_SERVICE`, `no-new-privileges`, certificates in a named volume. Rejected: nginx with certbot (more configuration and a renewal job), a tunnel service (a third party sees the traffic), a VPS (cost, not needed with a public IPv4).

**D2 Name from `.env`.** Compose reads `RECIPEBOOK_DOMAIN` with `${RECIPEBOOK_DOMAIN:?...}`, so a missing name stops `docker compose up` before containers change. `.env` is in `.gitignore` and `.dockerignore`. The router updates DuckDNS; its token is never on the Pi. Rejected: DNS challenge with the DuckDNS plugin (own Caddy build, token on the Pi).

**D3 IPv4 only.** DuckDNS gets only the IPv4 address, and the ports are published on `0.0.0.0`. Docker can replace the client address of IPv6 connections by its gateway, which would put all clients into one login limit.

**D4 Port 8090 on loopback.** `127.0.0.1:8090:8000`. The home network cannot reach it, the existing health check keeps working, and `ssh -L` gives access if the name or certificate fails. Rejected: no port at all (no way in when HTTPS is broken).

**D5 Trust only the proxy address.** The compose network has a fixed subnet and Caddy a fixed address in it. `FORWARDED_ALLOW_IPS` names only this address, so Uvicorn ignores `X-Forwarded-For` from anybody else. Caddy replaces the header sent by clients (its default without `trusted_proxies`). The login reads `request.client.host`.

**D6 Limit per address: 20 failures in 15 minutes.** A sliding window in memory next to the limit per username, for at most 1000 addresses, oldest first out. The attempt counts before the hash check and is taken back on success; a success does not clear older failures. A household shares one address, so the limit is well above the 5 of the username. Rejected: a rate limit plugin in Caddy (own build, and Caddy does not know which login failed).

**D7 Security headers in the app.** One middleware for all answers, so pytest and `make check-ui` test them, and the browser checks fail on any CSP error. CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. PrimeVue adds `<style>` elements at runtime, so styles need `'unsafe-inline'`; scripts do not. HSTS (one year, no `includeSubDomains`, no preload) is sent only when `session_cookie_secure` is on. `/docs` and `/redoc` load scripts from a CDN, so they get no CSP when they are switched on for development. Rejected: headers in the Caddyfile (not covered by the browser checks).

**D8 Request size 1 MB in Caddy.** Recipes are far smaller. Issue #4 (images) raises it.

**D9 `make check-proxy`.** Starts the compose project under its own name with `RECIPEBOOK_DOMAIN=localhost`, for which Caddy uses its own local certificate authority, and with other ports and a temporary data directory from `docker-compose.check.yml`. It always removes its containers and volumes. It needs Docker, so it is not part of `make check`; CI runs it as its own job.

**D10 Limits against slow uploads (review R1).** The app reads a body before it checks the session, so strangers can hold uploads open. Caddy ends a request whose body is not complete after 30 seconds (`servers { timeouts { read_body 30s } }`), and the app container may use at most 512 MB (`mem_limit`; it needs about 80 MB, plus 64 MB for each of two password hashes). When the limit is hit, only the app restarts and the other services on the Pi keep their memory. Rejected: 10 seconds (too short for a weak mobile connection).

## Risks

- **Internet or DuckDNS is down** → the app is not reachable by name, also at home. Mitigation: SSH tunnel (D4).
- **The home network is behind one address** → 20 wrong passwords at home block new logins there for up to 15 minutes. Running sessions are not affected.
- **A restart clears the counters** → accepted as in ADR-13.
- **HSTS** → browsers refuse HTTP for this name for a year. Accepted; the name is used only for this app.

## Migration Plan

1. The owner creates the DuckDNS name, sets it up in the router and writes `.env` on the Pi. Ports stay closed.
2. Deploy. Check loopback health, headers and that 8090 is closed in the home network.
3. The owner opens 80 and 443 (TCP) in the router. Caddy gets the certificate; restart it if it is still waiting for a retry.
4. Check from a mobile network.

Rollback: close the router ports, check out the previous commit, `docker compose up -d --build --remove-orphans`. No migration has to be undone.
