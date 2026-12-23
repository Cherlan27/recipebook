Every task is test first: write the failing test (pytest with `TestClient`, Vitest with `mountWithPrimeVue` and mocked `fetch`), then the minimal code, then refactor. No task needs a running server or Docker. The mockups in `docs/design/issue-10-recipe-filter/` (README, pages, `ux-review.md`) are the reference for texts, layout and states.

## 1. Decision record

- [x] 1.1 Write `docs/adr/0012-filtered-recipe-list-envelope.md` (Status "Accepted"): server-side filtering with query parameters, the `{items, total}` envelope, `lower-upper` ranges, repeated `tags`, paging left for later (design D1–D3).

## 2. Search key

- [x] 2.1 Requirement "Recipes carry a search key of their name", scenario "Key follows the name": `recipes.name_key` set by a `@validates("name")` hook through a shared normalization helper (design D4).
- [x] 2.2 Requirement "Upgrading fills the search key of existing recipes", scenario "Upgrade of a database with recipes": Alembic revision (add nullable, fill from `name` in Python, set not null); the drift test stays green.

## 3. List API

- [x] 3.1 Envelope: all scenarios of "Recipe list endpoint returns all recipes sorted by number", including "Total counts all recipes while filtering" (design D1); update the existing list tests to the new shape.
- [x] 3.2 Scenarios "Search ignores case for umlauts", "Words match in any order", "Decomposed input matches", "Wildcards are literal", "Blank search does not filter" (design D4).
- [x] 3.3 Scenarios "All chosen tags are required", "Tag case does not matter", "Unknown tag" (design D3).
- [x] 3.4 Scenarios "Time range", "Open upper bound", "Effort and kids' favorite ranges", "Without a range, empty values stay", "Filters combine" (design D2).
- [x] 3.5 Scenarios "Reversed range", "Bound outside the field's range", "Not a number": `422` naming the parameter.

## 4. Tag list API

- [x] 4.1 Scenarios "Tags sorted by use" and "No tags": `api/routes/tags.py`, included in `main.py` (design D5).

## 5. API client

- [ ] 5.1 `fetchRecipes(params?, signal?)` returns `{items, total}` and builds `q`, repeated `tags`, `time`, `effort`, `kids`; `fetchTags()`; an aborted request rejects with the abort error, not `BackendUnavailableError` (design D7).
- [x] 5.2 Move `RecipeFormView` to the envelope (next number from `items`) and its tag suggestions to `fetchTags()`; its existing tests stay green with updated mocks only (design D5).

## 6. Filter logic

- [x] 6.1 `recipeFilter.ts`: `parseQuery`, `toQuery`, `toApiParams`, `activeCount`, `normalizeRange`, range texts and chip labels (design D6, D8). Cover the texts "15–60 min", "Up to 60 min", "From 90 min", "Any time", "Easy – Medium", "Medium only", "Any effort", "5 or more", "Kids 5–10", "Any rating"; scenario "Invalid address values"; scenario "Equal thumbs split by direction".

## 7. Overview

- [x] 7.1 Scenarios "Overview shows recipes sorted by number", "Card of a recipe with only the required fields", "Empty-database hint" with the envelope (`total` 0 hides search and "Filters").
- [x] 7.2 Scenarios "Search after typing stops" and "Clear the search" (300 ms, fake timers).
- [x] 7.3 Scenarios "Address restores the filters", "Back from a recipe"; filter changes use `router.replace` (design D6).
- [x] 7.4 Scenarios "Chip removed" and "Count with filters": chip row with "Clear all", "N of T recipes" / "T recipes" in a polite live region.
- [x] 7.5 Scenario "No match" with "Clear search and filters".
- [x] 7.6 Scenarios "Older answer arrives late" and "Loading state": abort plus sequence guard, dimmed cards, "Searching …"; a failed request shows the backend-unreachable hint (design D7).

## 8. Filter panel

- [x] 8.1 Scenarios "Count on the Filters button" and "Main button closes without changing the result": `components/FilterPanel.vue` in a `Drawer` (bottom below 640 px, right from 640 px), "×", Escape, backdrop, "Clear all", the note on empty values (design D9).
- [x] 8.2 Scenarios "Quick pick" and "Rare tag found by search": six "Most used" toggle buttons with counts from `fetchTags()`, "Other tags" `AutoComplete` without the quick picks.
- [x] 8.3 Scenarios "Range text and parameter", "Open top stop", "Full range does not filter": three range sliders, value text above each, commit on `slideend` and 300 ms after a key, per-thumb label and `aria-valuetext` (design D8).
- [x] 8.4 Styles from the mockups (`filter.css`) into the components or `style.css`: thumbs 28 px with a 44 px hit area, selected tag count pure white, contrast at least 4.5:1.

## 9. Documentation

- [ ] 9.1 arc42: chapter 05 (`GET /api/tags`, list envelope and parameters, `recipeFilter.ts`, `FilterPanel.vue`, `recipes.name_key`), chapter 08 (search normalization shared by tags and recipes), chapter 09 (ADR 12).

## 10. Verification

- [ ] 10.1 Run `make check`; it passes twice in a row.
- [ ] 10.2 Manual: scenario "Manual acceptance of search and filters against the mockups" at 390, 768 and 1280 px (product owner, before merge).
- [ ] 10.3 Manual: scenarios "Upgrade on the Raspberry Pi" and "Empty state on the Raspberry Pi" (deployment check).
