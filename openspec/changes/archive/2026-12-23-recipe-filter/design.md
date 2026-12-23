## Context

`GET /api/recipes` returns a bare array of all recipes; the overview (`RecipeListView`) shows it, and the form (`RecipeFormView`) loads it for the next number and the tag suggestions (#25, design D4/D5). Tags already store a case-folded `name_key` (NFC, trim, `casefold()`), because SQLite's `LIKE`, `NOCASE` and `lower()` fold only ASCII. Routes use hash mode (ADR 9); state lives in the views (ADR 3); PrimeVue 4 (ADR 11). All UI rules, texts and states are in `docs/design/issue-10-recipe-filter/` (README, `ux-review.md`).

## Goals / Non-Goals

**Goals:** search and filter in the backend so the list stays small as the book grows; an API shape that allows paging later without a break; logic that pytest and Vitest can test without a browser.

**Non-Goals:** paging (`limit`/`offset`), full-text search (FTS5), extra database indexes, sorting options, filtering by servings.

## Decisions

**D1 – Envelope list answer (ADR 12).** `GET /api/recipes` answers `{"items": [...], "total": n}`; `total` counts all recipes without filters, so the overview shows "3 of 7" and tells "no match" from "empty book" with one request. Paging can add `limit`/`offset` and a `next` field later without a break. Rejected: `X-Total-Count` header (hidden, needs CORS exposure), a second count request.

**D2 – Range parameters as `lower-upper`.** `time`, `effort`, `kids` are strings parsed by one FastAPI dependency into `(lower, upper | None)`; a bad value raises `RequestValidationError`, so `422` has FastAPI's `{detail: [{loc: ["query", "<param>"], msg}]}` shape. The same format is used in the address. Rejected: `time_min`/`time_max` pairs (twice the parameters, and the address would need its own format).

**D3 – Tags as repeated parameters.** `tags=main&tags=pasta` (FastAPI `list[str] = Query([])`), in the API and in the address. Rejected: a comma list (tag names may contain commas). AND is one `EXISTS` subquery per tag on `recipe_tags`/`tags.name_key`.

**D4 – Search key column `recipes.name_key`.** Text, not null, not unique; set by a `@validates("name")` hook like `Tag`, with a shared helper for NFC + trim + `casefold()`. The search normalizes `q` the same way, splits it at whitespace (`str.split()`), and adds one `name_key LIKE :pattern ESCAPE '\'` per word, joined with AND, after escaping `\`, `%`, `_`. So "suppe linsen" finds "Linsen Suppe"; no word means no filter. Rejected: matching `q` as one connected text (word order would matter). The Alembic revision adds the column nullable, fills it in Python from `name`, then sets it not null in a batch operation. Rejected: Python-side filtering (loads every row), an ICU extension (not in the stock SQLite on the Pi), FTS5 (later, with more recipes).

**D5 – Tag list endpoint in `api/routes/tags.py`.** `GET /api/tags` → `[{name, recipes}]`, one grouped query, sorted by count desc, then `name_key`. The form's suggestions use it; the form still loads `GET /api/recipes` without filters for the next number (all items, no paging yet).

**D6 – Address is the source of truth.** Pure functions in `frontend/src/recipeFilter.ts`: `parseQuery(query) → Filters` (drops invalid values), `toQuery(filters)`, `toApiParams(filters)`, range texts and chip labels, `activeCount`, `normalizeRange` (D8). `RecipeListView` watches `route.query`, writes changes with `router.replace`, and requests the list with the parameters. Rejected: Pinia (one view owns the state, ADR 3).

**D7 – Latest request wins.** `fetchRecipes(params, signal)` passes an `AbortController` signal; the view aborts the running request before it starts a new one and ignores `AbortError`. A sequence number guards the update as well, so a late answer never replaces a newer one. The search waits 300 ms after the last keystroke; the clear button and chips apply at once.

**D8 – Sliders are PrimeVue `Slider` with `range` and `step` over stop indexes.** Time stops `[0, 15, 30, 45, 60, 90, 120, open]`, effort `[1, 2, 3]`, kids `0..10`. The app decides which bound a gesture moves (`moveThumb`): the moved thumb stops at the other thumb and never moves it, from equal thumbs the direction decides, and the choice holds until the gesture ends. `slideend` commits a pointer drag; a keyboard change (no `slideend`) commits after 300 ms. Labels and `aria-valuetext` per thumb go through the pass-through options `startHandler`/`endHandler`. The full range commits "no filter".

**D9 – Panel is PrimeVue `Drawer`.** `position` is `bottom` below 640 px and `right` from 640 px (`useMinWidth(640)`); a new `components/FilterPanel.vue` gets the filters and the tag list as props and emits changes. "Most used" are the first six entries of `GET /api/tags`; "Other tags" is `AutoComplete` with `multiple`, suggesting only the rest. The tag list is loaded once when the overview opens.
