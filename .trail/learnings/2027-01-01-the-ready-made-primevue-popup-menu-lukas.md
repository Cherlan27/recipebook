---
title: The ready-made PrimeVue popup menu does not fit the delete menu on the recipe page
author: Lukas
date: 2027-01-01
branch: issue-54-quiet-delete
id: l-161ae30e
scope: repo
status: active
src: agent
touches:
  - openspec/changes/quiet-delete/design.md
---

## Decided
- The proposal plans a small menu of our own beside Edit. The product owner approved this on 2027-01-01.

## Tried and ruled out
- The PrimeVue popup menu, tried in the browser as a throwaway change. After opening by keyboard no entry is active, so Enter does nothing and the menu stays open. After a click on the entry and "Keep recipe" the focus is lost to the page body.
- The same menu attached beside its button instead of at the end of the page: this repairs only the Tab order. The other two problems stay.

## Watch out
- The confirm dialog gives the focus back to the element that had it when the dialog opened. So the focus must move to the menu button before the dialog opens.
- PrimeVue has no public way to make the first entry active; it needs an internal method.

In the code: issue #54, `openspec/changes/quiet-delete/design.md` (D1, D2). Tried with PrimeVue 4 `primevue/menu`, `popup`, with and without `append-to="self"`; the internal method is `changeFocusedOptionIndex`. The confirm dialog stores its `target` in `onEnter` of `primevue/dialog`.
