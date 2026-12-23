# Review: public-https

## Round 1

Base `origin/main` @ a70dbfc · Head 9629615 · 2026-12-23 · Reviewer: claude/opus

### Summary

The login limits, the trust in `X-Forwarded-For`, the headers and the upgrade path do what the design says. One problem should be fixed before the ports open: a client without an account can hold uploads open without a time limit, and each one costs the app about 1 MB of memory. One gap in `check-proxy` is minor.

### Verification

| step | result |
|---|---|
| `make -j5 check check-ui` | ✅ 225 backend, 395 frontend, 12 specs, 97 browser checks |
| `make check-proxy` | ✅ 12 checks |
| `trail check` | ✅ no conflicts |
| Upgrade: compose file of `main` running, then `up -d --build` with the new one (project `recipebook-check`, Compose 2.35.1) | ✅ network recreated with the fixed subnet, both containers start |
| Forged `X-Forwarded-For` on the loopback port | ✅ ignored, the log shows the Docker gateway |
| Other host names | ✅ never reach the app: TLS alert for a foreign SNI, empty `200` for a foreign `Host`, redirect to the same foreign name on HTTP |
| Chunked body of 2 MB without `Content-Length` | ✅ `413` |

Not checked: the Raspberry Pi itself (its Compose version, memory and router), and a real certificate from Let's Encrypt. Task 6.2 covers this and is correctly still open.

### Findings

#### R1 · MAJOR · `Caddyfile:3`

No total time limit for request bodies. Caddy cuts an upload only after 60 s without data. A client that sends one byte every 4 s was still connected when the probe ended after 85 s.
Failure: the app reads the body before it checks the session, so no account is needed. 300 open uploads of 0.99 MB raised the app from 77 to 371 MB. One client with a few thousand connections can use up the memory of the Pi, which also runs other services; the login limit does not see these requests.
Proof: probe with real containers, `POST /api/recipes` without a cookie, stalled and trickling bodies.
Fix: global option `servers { timeouts { read_body 10s } }` (or 30 s for slow mobile uploads). With 10 s, the probe ended all stalled and trickling uploads after 10 s. Add a check to `scripts/check-proxy.sh`. This limits the time per upload, not the number of parallel connections; a `mem_limit` for the app would also protect the other services.

- Recommendation: fix — small change, and the app is about to be public
- Decision: fix — body timeout of 30 s in Caddy and a memory limit of 512 MB for the app
- Status: fixed

#### R2 · MINOR · `scripts/check-proxy.sh:185`

No check reads the trusted address of the real `docker-compose.yml`. The override replaces the subnet, both addresses and `FORWARDED_ALLOW_IPS`, so the forged-header check only proves the values of the check file. The real values are correct today (read from `docker compose config`: Caddy and `FORWARDED_ALLOW_IPS` are both `172.28.0.12`).
Failure: when somebody later changes the subnet and forgets one of the two places, all checks stay green. All clients then share Caddy's address, and 20 wrong passwords from any stranger block every login.
Fix: in `check_port_bindings`, or a check next to it, compare Caddy's `ipv4_address` with `FORWARDED_ALLOW_IPS` in the JSON that is already read there.

- Recommendation: fix — a few lines, and it guards the main security assumption (D5)
- Decision: fix
- Status: fixed

### Nits

- N1 · `README.md:326` — `backups/` holds password hashes for a moment and is not in `.gitignore`; add it.
- N2 · `docs/arc42/adoc/04_solution_strategy.adoc` — "redirects HTTP to the application" should say "redirects HTTP to HTTPS and forwards to the application".
- N3 · `README.md`, deployment step 2 — `export RECIPEBOOK_UID=...` is lost in the next shell; point to `.env`, which already has these two values.

Decision for N1 to N3: fix.

Status of N1 to N3: fixed.
