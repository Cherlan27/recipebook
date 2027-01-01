---
title: "A recipe can carry one optional web address as its source, shown as a short link beside the tags"
author: Lukas
date: 2026-12-28
branch: issue-44-recipe-source-url
id: l-b381c9c0
scope: repo
status: active
src: agent
touches:
  - docs/design/issue-44-recipe-source-url/README.md
  - backend/app/schemas/recipe.py
  - backend/app/models/recipe.py
  - frontend/src/recipeForm.ts
  - frontend/src/views/RecipeFormView.vue
  - frontend/src/views/RecipeDetailView.vue
---

## Decided
- The source is a web address only, one per recipe, and optional. The product owner asked for the address of recipes that have one.
- The recipe page shows only the domain, beside the tags, so it is visible at once and stays short on the phone.
- A missing "https://" is added on save, because people leave it out when they type an address. Without it the browser treats the link as a page inside the app.
- Only http and https addresses are accepted. A stored "javascript:" address would run as a link in the app.

## Tried and ruled out
- The source below ingredients and steps (a mockup was built and compared): out of sight in long recipes.

## Watch out
- Import of a recipe from its address, and sources without an address (a cookbook page), were left out of the issue by the agent as a scope proposal. The product owner has not asked for them or discussed them.
- Sharing from a phone app can paste a title before the address. The error text should help with that.

In the code: issue #44, mockups and review in `docs/design/issue-44-recipe-source-url/README.md`. It will touch `backend/app/schemas/recipe.py` (`RecipeWrite`, `RecipeDetail`), `backend/app/models/recipe.py`, `frontend/src/recipeForm.ts` (`validate`, `toWriteBody`), `frontend/src/views/RecipeFormView.vue` and `frontend/src/views/RecipeDetailView.vue`.
