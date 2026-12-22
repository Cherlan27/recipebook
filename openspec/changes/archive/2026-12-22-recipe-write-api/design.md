## Context

`app/api/routes/recipes.py` has only the two GET endpoints; there is no service layer (ADR 6: routes, schemas, models, db). The `Tag` model normalizes names (NFC, trim, `casefold()` into the unique `name_key`). `nr` is unique in the database; the database removes links on delete (ADR 8) but keeps tags. Tests use `TestClient` against a migrated temporary database (`tests/conftest.py`).

## Goals / Non-Goals

**Goals:** endpoints the form in #25 can call directly, with errors it can map to fields.

**Non-Goals:** partial update (PATCH), bulk operations, authentication (#5), a next-number endpoint (the frontend computes it).

## Decisions

**D1 – One write schema, FastAPI's default 422 format.** `RecipeWrite` in `app/schemas/recipe.py` with `Field` bounds and a validator that trims `name` and rejects an empty one. Errors stay in FastAPI's `{"detail": [{"loc": [...], "msg": ...}]}` shape, so #25 maps `loc[-1]` to the field. Rejected: a custom error format (extra code, no benefit for one client).

**D2 – `409` body names the existing recipe.** `{"detail": {"message": "Number 12 is already used by \"Pasta\".", "recipe": {"id": 1, "name": "Pasta"}}}`. The route checks the number before writing; an `IntegrityError` on the unique `nr` at commit (two writes at once) also answers `409`. Rejected: relying on the `IntegrityError` alone (it does not tell which recipe).

**D3 – Tag name rule in one place.** Extract `normalize_tag_name(value) -> (name, key)` in `app/models/tag.py`; the model validator and the API both use it. Rejected: repeating NFC/trim/casefold in the route.

**D4 – Tag helpers stay in the route module.** Private functions `_resolve_tags(db, names)` and `_delete_unused_tags(db)` in `recipes.py`. A service layer would need an ADR and has only one caller. Revisit when a second router needs them.

**D5 – Orphans removed by one statement before commit.** `DELETE FROM tags WHERE NOT EXISTS (SELECT 1 FROM recipe_tags WHERE tag_id = tags.id)` after the flush of a replace or delete, in the same transaction. It also removes orphans left by direct database edits, which is intended.

**D6 – `PUT` replaces the whole recipe.** The form always sends every field; missing optional fields become `null`. Rejected: `PATCH` (a second validation path nobody needs yet).

## Risks / Trade-offs

- [Two clients write the same `nr` at once] → the unique constraint plus D2's `IntegrityError` mapping answer `409` instead of `500`.
- [`updated_at` equality in tests] → tests compare `created_at` only and check `updated_at` changed by setting an old value first, never by comparing two clock reads.
