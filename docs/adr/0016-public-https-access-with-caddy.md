# 16. Public HTTPS access with Caddy in its own container

Date: 2026-12-23

## Status

Accepted

## Context

The recipe book runs on a Raspberry Pi behind a home router with a public IPv4 address (ADR-7). The users want their recipes outside the home too, and passwords must not travel unencrypted (issue #28). Ports 80 and 443 are free on the Pi; other services run there with host networking. The app is one Uvicorn process with in-memory login counters. ADR-7 scoped the deployment to the home network and left TLS, authentication and public exposure open; authentication arrived with ADR-13, and this ADR closes the rest.

## Decision

- **Caddy in its own container** (D1). It handles the certificate, its renewal and the HTTP-to-HTTPS redirect without extra tools. It runs with `admin off`, all capabilities dropped except `NET_BIND_SERVICE`, `no-new-privileges`, and the certificates in a named volume so they survive a new container. The logs of both containers are rotated (`json-file`, 10 MB per file, 5 files): the log lives on the SD card and strangers can write lines into it. Rejected: nginx with certbot (more configuration and a renewal job), a tunnel service (a third party sees the traffic), a VPS (cost, not needed with a public IPv4).
- **The public name comes from `.env` on the device** (D2). Compose reads `RECIPEBOOK_DOMAIN` with a required substitution, so a missing name stops `docker compose up` before containers change. `.env` is in `.gitignore` and `.dockerignore`; no name, token or address lives in the repository. The router updates the free DuckDNS name; its token is never on the Pi. Rejected: the DNS challenge with the DuckDNS plugin (own Caddy build, token on the Pi).
- **IPv4 only** (D3). DuckDNS gets only the IPv4 address, and the ports are published on `0.0.0.0`. Docker can replace the client address of IPv6 connections by its gateway, which would put all clients into one login limit.
- **Port 8090 binds to the loopback address of the Pi** (D4): `127.0.0.1:8090:8000`. The home network cannot reach it, the existing health check keeps working, and `ssh -L` gives emergency access when the name or the certificate fails. Rejected: no port at all, which leaves no way in when HTTPS is broken.
- **The app trusts only its own proxy for forwarding headers** (D5). The compose network has a fixed subnet and Caddy a fixed address in it; `FORWARDED_ALLOW_IPS` names only this address, so Uvicorn ignores `X-Forwarded-For` from anybody else. Caddy replaces the header sent by clients. The login reads `request.client.host`, which Uvicorn sets from the trusted header.
- **Failed logins are limited per client address: 20 in 15 minutes** (D6). A sliding window in memory next to the limit per username (ADR-13), for at most 1000 addresses, oldest first out. The attempt counts before the hash check and is taken back on success; a success does not clear older failures. The household shares one address, so 20 sits well above the 5 per username. Rejected: a rate-limit plugin in Caddy (own build, and Caddy does not know which login failed).
- **Security headers are sent by the app, not by the proxy** (D7). One middleware adds them to every answer, so pytest and the browser checks test them and the browser checks fail on any CSP error. CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. PrimeVue adds `<style>` elements at runtime, so styles need `'unsafe-inline'`; scripts do not. Issue #4 (ADR-17) widened `img-src` to `'self' data: blob:`: the recipe photo preview in the form shows the chosen file through an object URL, and `blob:` is allowed for images only. HSTS (one year, no `includeSubDomains`, no preload) goes out only when the secure cookie is switched on. `/docs` and `/redoc` load scripts from a CDN, so they get no CSP when they are switched on for development. Rejected: headers in the Caddyfile (not covered by the browser checks).
- **The proxy rejects request bodies larger than 1 MB** (D8). Recipes are far smaller; issue #4 (images) raises it: ADR-17 allows 16 MB on `/api/recipes/<number>/photo` only, and the application checks the session before it reads a photo body, so strangers cannot fill the memory of the app with the larger limit.
- **Slow uploads are limited** (D10). Caddy ends a request whose body is not complete after 30 seconds, and the app container may use at most 512 MB, so strangers cannot use up the memory of the Pi. Rejected: 10 seconds (too short for a weak mobile connection).

## Consequences

- This amends ADR-7: the single container stays, but the deployment is no longer home-network-only, and port 8090 is loopback-only. The rejected two-container split of ADR-7 was about serving the frontend; here the second container is a TLS proxy, which the app cannot replace.
- The app is reachable from the internet: the login limit per address, the security headers and the `Secure` cookie are what protect it. The deployment sets `RECIPEBOOK_SESSION_COOKIE_SECURE=true` and an empty CORS origin list.
- If the internet or DuckDNS is down, the app is not reachable by name, also at home; the SSH tunnel (D4) stays as the way in.
- 20 wrong passwords from the home network block new logins there for up to 15 minutes; running sessions are not affected. A restart clears the counters, as accepted in ADR-13.
- HSTS makes browsers refuse plain HTTP for this name for a year; accepted, because the name is used only for this app.
- Rollback needs no migration: close the router ports, check out the previous commit, rebuild.