---
title: Delete on the recipe page moves into a menu beside Edit
author: Lukas
date: 2027-01-01
branch: issue-54-quiet-delete
id: l-333c5141
scope: repo
status: active
src: agent
touches:
  - frontend/src/views/RecipeDetailView.vue
  - frontend/ui-checks/colors.check.mjs
  - frontend/ui-checks/calendar.check.mjs
---

## Decided
- The product owner wants delete to stand out less, because recipes are almost never deleted and the button must not be hit by accident.
- "Delete recipe" goes into a "⋯" menu beside "Edit". The product owner chose this from three clickable mockups. The confirm question stays as it is.

## Tried and ruled out
- A quiet link at the end of the recipe page: the agent proposed it, the product owner chose the menu instead and gave no reason.
- Delete only in the edit form: a detour over another page, which the issue excludes. It would also need a rule for unsaved changes.

## Watch out
- After "Keep recipe" the menu entry no longer exists, so the focus must go back to the menu button.

In the code: issue #54, mockups in `docs/design/issue-54-quiet-delete/`. It will touch `frontend/src/views/RecipeDetailView.vue` and the checks that press "Delete" in `frontend/ui-checks/colors.check.mjs` and `frontend/ui-checks/calendar.check.mjs`.
