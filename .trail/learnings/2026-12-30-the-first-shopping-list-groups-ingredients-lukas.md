---
title: The first shopping list groups ingredients by recipe and does not add up equal ones
author: Lukas
date: 2026-12-30
branch: main
cost: { minutes: 1, tokens: 2488 }
id: l-c9e5ac5d
scope: repo
status: active
src: agent
touches:
  - backend/app/models/recipe.py
  - frontend/src/toLines.ts
  - backend/app/api/recipe_filters.py
  - frontend/src/recipeFilter.ts
  - frontend/src/components/AppHeader.vue
---

## Decided
- One shared list in its own area. Recipes are added with a button, their ingredients stay grouped by recipe and can be ticked off.
- Own entries without a recipe are part of the first version.
- Adding up equal ingredients comes later as its own issue, at the user's request.
- Filtering recipes by ingredient is a filter field of its own: several ingredients, and a recipe must contain all of them.

## Tried and ruled out
- Adding up equal ingredients now: ingredients are free text in German and English with mixed units, so wrong sums would lead to wrong shopping.
- Taking over a whole calendar week: offered, not chosen for the first version. No reason was given.
- Letting the normal search also look into ingredients: more unexpected hits.
- "What can I cook with what I have", sorted by match: much larger, and imprecise with free text.

## Watch out
- Copying the ingredient lines when a recipe is added is an assumption of the issue, not a decision of the user. The same holds for matching inside words, where "Ei" also finds "Reis".
- About one in five ingredient lines does not start with a number, and most recipes have no number of servings. Scaling and adding up must cope with both.

In the code: issues #57 (ingredient filter), #60 (scaling), #61 (shopping list), #62 (adding up). Ingredients are one text column in `backend/app/models/recipe.py`, split by `toLines` in `frontend/src/toLines.ts`; filters in `backend/app/api/recipe_filters.py` and `frontend/src/recipeFilter.ts`; navigation in `frontend/src/components/AppHeader.vue`.
