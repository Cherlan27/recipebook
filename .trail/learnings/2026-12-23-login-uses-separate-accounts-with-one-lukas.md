---
title: "Login uses separate accounts with one shared recipe book, hosted on the Pi"
author: Lukas
date: 2026-12-23
branch: main
cost: { minutes: 1, tokens: 10152 }
id: l-e6edbada
scope: repo
status: active
src: agent
---

## Decided
- Each person gets an own account; everyone who is logged in sees and edits the same recipes. Single accounts can be blocked and the recipe table stays unchanged.
- Sessions live in the database, so logout and blocking work at once. No open registration: the app will be public, accounts are created by a command on the Pi.
- Public access comes after the login, as a separate issue, on the Raspberry Pi behind Caddy. The home connection has a public IPv4 address, so a VPS should not be needed.

## Tried and ruled out
Options dropped during refinement, none was built:
- One shared account: a password change logs everybody out.
- Accounts with private recipes: every recipe needs an owner and sharing rules, much more work.
- JWT: a blocked account stays valid until the token expires.
- Basic auth in the proxy: no real login page, no clean logout.
- nginx: does the same job, but needs more setup for certificates.

## Watch out
- Do not open router ports before the login runs on the Pi; without it anyone can read and change recipes.
- Access from outside is not tested yet.

In the code: nothing implemented yet. GitHub issues #5 (login) and #28 (HTTPS with Caddy); planned: tables `users` and `sessions`, `argon2-cffi`.
