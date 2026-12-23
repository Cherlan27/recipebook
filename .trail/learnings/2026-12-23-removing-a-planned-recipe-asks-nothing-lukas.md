---
title: Removing a planned recipe asks nothing and relies on an undo message that stays at least ten seconds
author: Lukas
date: 2026-12-23
branch: issue-33-week-calendar
id: l-a42b06a3
scope: repo
status: active
src: agent
touches:
  - docs/design/issue-33-week-calendar/README.md
  - frontend/src/views/RecipeDetailView.vue
  - docs/design/issue-33-week-calendar/ux-review.md
---

## Decided
- Removing a recipe from a day happens at once, with "Undo" in the message. Because this is the only protection, messages with an action stay at least 10 seconds and pause on pointer or focus.
- A recipe opened from the calendar links back to the same week, not to the overview.
- The recipe page also shows the next planned day, so that two people do not plan the same recipe twice in the shared plan.

## Tried and ruled out
- Keeping the recipe picker open to add a main dish and a side dish in one go: the product owner wants it to close after a choice.
- The usual message duration of the app for "Undo": 3 seconds are too short to read, decide and tap.

## Watch out
- Do not copy the `life: 3000` of the existing success messages for messages with an action.

In the code: issue #33; existing toasts in `frontend/src/views/RecipeDetailView.vue`; findings U1, U2 and U11 in `docs/design/issue-33-week-calendar/ux-review.md`.
