---
title: The main navigation is a second header row on phone and tablet so that the shopping list fits later
author: Lukas
date: 2026-12-23
branch: issue-33-week-calendar
id: l-50f06681
scope: repo
status: active
src: agent
touches:
  - docs/design/issue-33-week-calendar/README.md
  - docs/design/issue-33-week-calendar/calendar.css
  - docs/design/issue-33-week-calendar/calendar.html
  - frontend/src/components/AppHeader.vue
---

## Decided
- Recipes, calendar and later the shopping list are areas of their own. On phone and tablet they share a second header row with equal columns; from 1024 px they sit inside the header.
- Only areas that are used on their own go there. Account actions and settings belong next to the username.

## Tried and ruled out
- Areas inside the header from 640 px: fits with two areas, but with three the header overflows and the username disappears.
- A bar at the bottom of the phone: collides with the save bar of the recipe form and with toasts, and always takes space from the recipe.
- A menu button: hides two or three areas behind an extra tap.

## Watch out
- Three areas fit from 320 px with a short label ("Shopping", not "Shopping list"). Four squeeze the icons on the phone; then put the icon above the label.

In the code: issue #33; header in `frontend/src/components/AppHeader.vue`; measured with `docs/design/issue-33-week-calendar/navigation.html`, styles in `calendar.css` (`.main-nav`).
