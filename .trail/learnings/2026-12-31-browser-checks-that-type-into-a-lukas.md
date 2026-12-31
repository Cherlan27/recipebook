---
title: Browser checks that type into a tag field must first wait for the tag list and then for the final suggestions
author: Lukas
date: 2026-12-31
branch: issue-35-tag-accessible-names
cost: { minutes: 7, tokens: 87156 }
id: l-1b0dde70
scope: repo
status: active
src: agent
touches:
  - frontend/ui-checks/tags.check.mjs
  - frontend/src/views/RecipeFormView.vue
  - frontend/src/components/FilterPanel.vue
---

## Decided
- Screen readers hear only the tag name of a suggestion. The number of recipes stays visible but is not read out, because the issue asks for the tag name.
- Someone who types before the tag list has arrived sees only the row for a new tag until the next key. This stays as it is and gets no issue: the time window is very short, and saving reuses an existing tag of the same name, so no double tag appears.
- A general accessibility check of all pages is its own issue for later, not part of this fix.

## Tried and ruled out
- Waiting for any suggestion before the next key: 1 of 12 runs under load failed. The rows of the shorter text were still shown, and the arrow keys lost their place when the final rows came.
- Waiting for the final rows only: 1 of 20 runs under load failed. The typing began before the tag list was there, and suggestions are not computed again when it arrives later.

## Watch out
- A single green run proves little for such checks. Both races showed only with several runs in parallel; delaying the answer of the tag list made the second one fail every time.
- The input row of the tag field is an option too, so counting options gives one more than the chosen tags.

In the code: issue #35, general check in #64. Helpers `newForm`, `openOverview`, `waitRows` and `waitFocusedRow` in `frontend/ui-checks/tags.check.mjs`; the late list comes from `fetchTags()` in `RecipeFormView.vue` and `RecipeListView.vue`. To reproduce: delay `/api/tags` by 700 ms with `page.route`, or run `node scripts/checkUi.mjs tags` in four processes beside `make check-backend`.
