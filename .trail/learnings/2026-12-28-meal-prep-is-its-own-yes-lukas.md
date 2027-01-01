---
title: "Meal prep is its own yes/no field on the recipe, not a tag"
author: Lukas
date: 2026-12-28
branch: issue-50-meal-prep
id: l-2eb1cff6
scope: repo
status: active
src: agent
---

## Decided

- Whether a dish suits meal prep is a yes/no field of the recipe, off by default. The product owner agreed after asking for a critical check of the first idea, a tag.
- "No" and "not set" are the same. Nobody needs to tell them apart, and a third state would make the form and the filter harder.
- "Freeze" stays a tag. Few recipes have it, and all of them also suit meal prep.
- The field comes before the one-time import of the family's collection, so the value arrives in the right place and no tags must be converted later.

## Tried and ruled out

- A tag "Meal Prep". It needs no code, but the editor has to think of it for every new recipe, and different spellings become different tags. The filter would then find only a part of the recipes.

## Watch out

- A user can still type a tag with the same name. The field does not know about it.
- The switch of the component library has no property for a hint text. The hint must be connected to the inner input, or a screen reader does not read it.

In the code: `search_key` only folds upper and lower case, so "Meal Prep", "Mealprep" and "Meal-Prep" are three tags. PrimeVue 4 `ToggleSwitch` takes `inputId` for the label; pass `aria-describedby` through `:pt="{ input: { ... } }"`. Issue #50, import in #48, mockups in `docs/design/issue-50-meal-prep/`.
