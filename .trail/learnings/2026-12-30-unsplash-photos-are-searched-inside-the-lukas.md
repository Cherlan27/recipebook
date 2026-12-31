---
title: "Unsplash photos are searched inside the app and must be loaded from Unsplash, not copied"
author: Lukas
date: 2026-12-30
branch: main
cost: { minutes: 1, tokens: 2488 }
id: l-2e598010
scope: repo
status: active
src: agent
touches:
  - backend/app/middleware.py
  - frontend/src/components/RecipePhotoField.vue
---

## Decided
- The user wants the photo search inside the recipe form, where one tap takes over a photo.

## Tried and ruled out
- A link that opens the Unsplash search, with download and upload by hand: recommended because it is small and fits the stored photos, but the user chose the search in the app.

## Watch out
- The Unsplash API rules forbid storing an own copy of a photo picked through the API. Uploaded photos are stored by the app itself, so a recipe photo gets a second kind.
- The photographer and Unsplash must be named wherever the photo is shown, also on the small overview cards.
- Embedding means that the browser of every user contacts Unsplash directly, which matters for privacy.

In the code: issue #63. ADR-17 (photos as files) needs an addition, the Content-Security-Policy in `backend/app/middleware.py` must allow the Unsplash image host, the form field is `frontend/src/components/RecipePhotoField.vue`. The API wants `photo.urls` embedded and `download_location` called when a photo is taken over; 50 requests per hour without approval.
