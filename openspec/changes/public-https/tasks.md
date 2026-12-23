## 1. Decision

- [x] 1.1 Write `docs/adr/0016-public-https-access-with-caddy.md` (status "Accepted") from design D1-D8. It amends ADR-7 (single container, home network only); add a pointer in ADR-7. List it in `docs/arc42/adoc/09_architecture_decisions.adoc`.

## 2. Login limit per client address

- [x] 2.1 Test, then code: the sliding window per address (D6), including the bound of 1000 addresses. Scenario "Limit ends when failures are old". Set times explicitly.
- [x] 2.2 Test, then code: the login route uses it with `request.client.host`. Scenarios "Many usernames from one address", "Other addresses are not affected", "Success does not clear the address", "Log entry". Reset the counters between tests as the existing throttle does.
- [x] 2.3 Test that Uvicorn's proxy handling with `FORWARDED_ALLOW_IPS` set to one address takes `X-Forwarded-For` from this address and ignores it from another one (D5).

## 3. Security headers

- [x] 3.1 Test, then code: middleware for all answers (D7). Scenarios "Headers on all kinds of answers", "HSTS only with HTTPS", "API documentation in development". Also check a `500` answer and a CORS preflight answer.
- [x] 3.2 Test that an empty `RECIPEBOOK_CORS_ALLOWED_ORIGINS` list gives no `Access-Control-Allow-Origin`, and the default still allows the development origin.
- [x] 3.3 Browser check in `frontend/ui-checks/security.check.mjs`. Scenario "User interface under the policy": an injected inline script and a script from another origin do not run. All existing checks pass unchanged.

## 4. Proxy and containers (needs Docker)

- [x] 4.1 `Caddyfile`, `docker-compose.yml`, `.env.example`, `.gitignore`, `.dockerignore` (D1-D5, D8). The deployment sets `RECIPEBOOK_SESSION_COOKIE_SECURE: "true"`, `RECIPEBOOK_CORS_ALLOWED_ORIGINS: "[]"` and `FORWARDED_ALLOW_IPS`. Caddy starts when the app is healthy.
- [x] 4.2 `docker-compose.check.yml`, a check script and `make check-proxy` (D9). Scenarios "HTTP is redirected", "Application over HTTPS", "Certificate survives a new container", "Name is missing", "Body too large", "Development origin in the deployment", "Forged address header through the proxy", "Unencrypted port in the home network". Also check: login over HTTPS sets a `Secure` cookie, and the four security headers and HSTS arrive once each. The script removes its containers, networks and volumes also after a failure.
- [x] 4.3 CI job `check-proxy` in `.github/workflows/check.yml`.

- [ ] 4.4 Limits against slow uploads (D10, review R1). Scenarios "Body arrives too slowly" and "Memory limit of the application".

## 5. Documentation

- [x] 5.1 README: public access (DuckDNS name, router update URL without the token in the repository, `.env`, order of the steps with the router ports last, what to check from outside), emergency access with an SSH tunnel, new environment variables, updates of system and containers, rollback. Replace the text about the home network without TLS and `http://<device-ip>:8090`.
- [x] 5.2 README: backup of `data/` outside the SD card: a consistent copy with SQLite's backup function while the app runs, copied to another machine, and how to restore it.
- [x] 5.3 arc42: deployment view, solution strategy, concepts (security), risks (TLS risk resolved; new: public exposure, dependence on DuckDNS and the internet connection; slowed-down logins). `CLAUDE.md` and `CONTRIBUTING.md`: `make check-proxy`.

## 6. Verification

- [ ] 6.1 `make check` passes twice in a row, `make check-ui` and `make check-proxy` pass.
- [ ] 6.2 Manual, after the merge, by the owner and the coordinator on the Raspberry Pi: scenarios "Access from outside", "Another device in the home network opens the application", "Unencrypted port in the home network", "Address of the home connection changes".
