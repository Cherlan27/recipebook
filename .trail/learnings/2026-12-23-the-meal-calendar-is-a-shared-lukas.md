---
title: The meal calendar is a shared week plan that also keeps the history of deleted recipes
author: Lukas
date: 2026-12-23
branch: issue-33-week-calendar
id: l-a28b80e4
scope: repo
status: active
src: agent
touches:
  - backend/app/models/recipe.py
  - frontend/src/views/RecipeDetailView.vue
  - frontend/src/components/AppHeader.vue
  - docs/design/issue-33-week-calendar/calendar.html
---

## Decided
- The product owner wants the calendar as plan and history in one. So an entry survives when its recipe is deleted: it keeps the recipe name and loses the link.
- Week view, one list per day with any number of recipes, no split into breakfast, lunch and dinner. One plan for everyone, like the shared recipe book.
- The shopping list is a separate topic, not part of the calendar.

## Tried and ruled out
- Deleting entries together with the recipe: leaves gaps in the history.
- Blocking the delete of planned recipes: a recipe cooked once could never be deleted.
- Marking recipes as deleted instead of removing them: touches list, search, tags and recipe numbers, too much for this purpose.
- A month view: recipe names do not fit into the cells on a phone.
- Seven columns below 1024 px: too narrow for recipe names, so the days are listed below each other.

## Watch out
- Tag links cascade when a recipe is deleted; calendar entries must not copy that pattern.

In the code: issue #33; `Recipe` and `recipe_tags` in `backend/app/models/recipe.py`; delete dialog in `frontend/src/views/RecipeDetailView.vue`; navigation goes into `frontend/src/components/AppHeader.vue`; mockups in `docs/design/issue-33-week-calendar/calendar.html`, where `calendar.css` holds a copy of the #32 color values.
