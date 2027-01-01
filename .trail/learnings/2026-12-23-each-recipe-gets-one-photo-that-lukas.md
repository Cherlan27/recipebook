---
title: "Each recipe gets one photo that is saved with the form, and only smaller versions are kept"
author: Lukas
date: 2026-12-23
branch: issue-4-recipe-photo
id: l-e48eac9a
scope: repo
status: active
src: agent
touches:
  - frontend/src/views/RecipeFormView.vue
  - frontend/src/views/RecipeListView.vue
  - frontend/src/views/RecipeDetailView.vue
  - backend/app/models/recipe.py
  - backend/app/api/routes/recipes.py
  - backend/app/core/config.py
  - docs/design/issue-4-recipe-photo/README.md
---

## Decided
- One photo per recipe. The product owner wants to start small; scans of paper recipes would mean PDF and several files, so they are a separate issue.
- The photo is part of the recipe form and changes only on save, so "Cancel" discards it like every other field.
- The server keeps a large and a small version and throws the original away. This saves space on the Pi and removes the location data.
- The overview shows a wide photo on top of the card. The product owner preferred it over the small photo that was recommended.
- Photos in the week calendar and the recipe picker are a follow-up issue.

## Tried and ruled out
- A small square photo beside the name: less scrolling on the phone, but the photo stays in the background.
- Uploading directly from the recipe page: two steps for a new recipe, and removing needs its own question or undo.
- Recipe and photo in one request: would change the existing JSON API. Base64 in JSON: about a third larger uploads.

## Watch out
- The recipe is saved before the photo. If only the photo fails, a retry must not create a second recipe.
- At the start no recipe has a photo, so empty photo areas dominate the wide layout. On the phone they are left out.

In the code: nothing is implemented yet. It will touch `frontend/src/views/RecipeFormView.vue`, `frontend/src/views/RecipeListView.vue`, `frontend/src/views/RecipeDetailView.vue`, `backend/app/models/recipe.py`, `backend/app/api/routes/recipes.py` and `backend/app/core/config.py` (RECIPEBOOK_UPLOAD_PATH). Mockups and review: `docs/design/issue-4-recipe-photo/README.md`.
