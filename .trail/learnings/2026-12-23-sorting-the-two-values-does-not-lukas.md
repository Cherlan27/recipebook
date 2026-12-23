---
title: Sorting the two values does not keep the thumbs of a PrimeVue range slider apart
author: Lukas
date: 2026-12-23
branch: issue-10-recipe-filter
id: l-4642332a
scope: repo
status: active
src: agent
touches:
  - frontend/src/components/FilterPanel.vue
  - frontend/src/recipeFilter.ts
  - openspec/changes/recipe-filter/review.md
---

## Decided
The app itself has to decide which bound a drag or a key sequence moves, and stop it at the other bound, because the slider component does not do this.

## Tried and ruled out
- Sorting the pair after every change: after a crossing the component still moves the same index, which now holds the other bound. The moved thumb pushes the other one along and the old bound is lost. From two equal thumbs the range collapses again on the next step.

## Watch out
- One step looks right. Only several steps in a row show the error, so test sequences, by key and by drag.
- Green tests and the local model's review both missed it; reading the component source and a probe with six key presses found it.
- The component reports pointer drags and key presses through the same update event. A delayed commit meant for keys also fires when a drag pauses.

In the code: PrimeVue 4 `Slider` with `range`, `handleIndex` and `updateModel` in `node_modules/primevue/slider/Slider.vue`; `frontend/src/components/FilterPanel.vue`, `normalizeRange` in `frontend/src/recipeFilter.ts`; `openspec/changes/recipe-filter/review.md` R5 and R6.
