# 12. Filtered recipe list: query parameters and an `{items, total}` envelope

Date: 2026-12-23

## Status

Accepted

## Context

Issue #10 adds search and filters to the overview. `GET /api/recipes` answers a bare array of all recipes, and the overview renders it as one long list. With a growing book the user needs to find a recipe by name, tags and ranges (time, effort, kids' favorite), and the interface must be able to say "3 of 7 recipes" — how many recipes match and how many exist in total. The overview lives behind hash routes (ADR-9) and keeps its state in the view (ADR-3); the database is SQLite on a Raspberry Pi.

## Decision

Filtering runs **in the backend**; the list answer becomes an envelope.

- **Parameters on `GET /api/recipes`.** Optional query parameters: `q` (name search), `tags` (repeated, one per tag), and `time`, `effort`, `kids` as ranges. Search and tags combine with AND; a recipe matches a range only when its field has a value inside it.
- **Ranges as `lower-upper` (design D2).** Each range parameter is one string `lower-upper` with both bounds included; the upper bound may be empty for "no upper bound" (`time=90-`). One dependency parses all three, so an invalid range (not `lower-upper`, reversed, or outside the field's range) raises a `RequestValidationError` and answers `422` with FastAPI's `{detail: [{loc: ["query", "<param>"], msg}]}` shape, like the write endpoints. The same format is used in the address (`#/?time=15-60`), so address and API need no translation layer.
- **Tags as repeated parameters (design D3).** `tags=main&tags=pasta` via FastAPI's `list[str] = Query([])`, in the API and in the address. A recipe matches only when it carries **all** given tags (one `EXISTS` subquery per tag on `recipe_tags`/`tags.name_key`). A comma-separated list was rejected because tag names may contain commas.
- **Name search on a stored key (design D4).** Recipes store `name_key`, the name after NFC normalization, trimming and case folding, set by a `@validates("name")` hook with the same helper style as `tags.name_key` — SQLite's `LIKE`, `NOCASE` and `lower()` fold only ASCII, so "käse" would miss "Käsespätzle". The search normalizes `q` the same way, splits it at whitespace, and adds one escaped `name_key LIKE :pattern ESCAPE '\'` per word, joined with AND, so "suppe linsen" finds "Linsen Suppe" and `%`/`_` stay literal. Matching `q` as one connected text was rejected because word order would matter. An Alembic revision adds the column nullable, fills it in Python from `name`, then sets it not null; Python-side filtering (loads every row) and FTS5 (later, with more recipes) were rejected.
- **Envelope answer (design D1).** `GET /api/recipes` answers `{"items": [...], "total": n}`. `items` holds the matching recipes sorted by `nr`, without pagination; `total` counts **all** stored recipes, regardless of filters. One request then tells the overview "3 of 7 recipes" and distinguishes "no match" from "empty book". Paging can later add `limit`/`offset` and a `next` field without a break; paging itself is a non-goal now. An `X-Total-Count` header was rejected (hidden, needs CORS exposure) and so was a second count request.
- **Tag counts endpoint (design D5).** `GET /api/tags` answers every tag with the number of recipes that carry it, sorted by count descending then name. The filter panel's quick picks and suggestions and the form's tag suggestions use it, never the filtered list.

## Consequences

- **BREAKING (API):** the list answer changes shape; the overview and the #25 form move to `{items, total}` in the same change.
- The frontend keeps search and filters in the address as the source of truth (design D6); `recipeFilter.ts` holds the pure parsing and text logic that pytest and Vitest can test without a browser.
- Only the answer to the latest request may update the list: the view aborts the running request and guards with a sequence number (design D7).
- The list route gains query parameters and a join-free count; below about 10,000 recipes a table scan beats maintaining extra indexes, so no new index is added.
- Full-text search (SQLite FTS5) stays a later option if the stored-key search ever gets too slow.