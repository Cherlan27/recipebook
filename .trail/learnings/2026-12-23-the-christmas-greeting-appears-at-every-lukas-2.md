---
title: The Christmas greeting appears at every opening of the app until someone turns it off for the day
author: Lukas
date: 2026-12-23
branch: issue-38-christmas-greeting
cost: { minutes: 3, tokens: 82561 }
id: l-ce06d6f7
scope: repo
status: active
replaces: l-85ba0bee
src: agent
touches:
  - docs/design/issue-38-christmas-greeting/README.md
  - docs/design/issue-38-christmas-greeting/greeting.css
  - docs/design/issue-38-christmas-greeting/greeting.html
  - openspec/changes/christmas-greeting/design.md
  - openspec/changes/christmas-greeting/proposal.md
  - openspec/changes/christmas-greeting/specs/christmas-greeting/spec.md
  - openspec/changes/christmas-greeting/tasks.md
  - backend/app/auth/sessions.py
  - frontend/src/App.vue
---

## Decided
The greeting belongs to the opening of the app, not to the login: a login lasts 30 days, so most people would never see it there. It appears on December 24, 25 and 26 at every opening, for logged-in people, also right after a login. The product owner wants a second button, "Don't show again today", that keeps it away on the device until the next day.

## Tried and ruled out
- Only after a real login, or a decorated login page: hidden from everyone who is still logged in.
- Automatically once per day: the product owner wants it at every opening and lets people turn it off themselves.
- A page of its own with a redirect: it interferes with the login flow. An overlay leaves the address alone.

## Watch out
- Unit tests and browser checks need a start date outside December 24 to 26. Otherwise the greeting covers the app on these days and CI fails.
- Keep the animation under 5 seconds and off with "reduce motion"; a longer one needs a pause control.

In the code: SESSION_DURATION in backend/app/auth/sessions.py; mockup in docs/design/issue-38-christmas-greeting/; overlay in frontend/src/App.vue.
