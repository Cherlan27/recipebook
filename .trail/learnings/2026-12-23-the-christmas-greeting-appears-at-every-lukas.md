---
title: "The Christmas greeting appears at every opening of the app, not only at the login"
author: Lukas
date: 2026-12-23
branch: issue-38-christmas-greeting
id: l-85ba0bee
scope: repo
status: active
src: agent
touches:
  - backend/app/auth/sessions.py
  - frontend/src/App.vue
---

## Decided
The product owner first asked for a greeting at the login. A login lasts 30 days, so most people would never see it. It now appears on December 24, 25 and 26 at every opening of the app, for logged-in people, also right after a login. Text in English: "Hoho, Merry Christmas". The Santa laughs for about 4 seconds, then keeps smiling.

## Tried and ruled out
- Only after a real login, or a decorated login page: hidden from everyone who is still logged in.
- Once per day and device: proposed, but the product owner wants it at every opening. So nothing is stored.
- A page of its own with a redirect: proposed against, because it interferes with the login flow. An overlay leaves the address alone.

## Watch out
- Existing unit tests and browser checks need a fixed date outside December 24 to 26. Otherwise the greeting covers the app on these days and CI fails.
- Keep the animation under 5 seconds and off with "reduce motion"; a longer one needs a pause control.

In the code: SESSION_DURATION in backend/app/auth/sessions.py; mockup in docs/design/issue-38-christmas-greeting/; overlay planned in frontend/src/App.vue.
