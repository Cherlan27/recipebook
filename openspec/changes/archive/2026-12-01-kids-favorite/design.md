## Context

`recipes.kid_friendly` is a non-native enum with the CHECK `ck_recipes_kid_friendly`. Migrations run at startup in batch mode (`render_as_batch=True`) with foreign keys off (ADR-8). A drift test compares the models with the migrations. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:** one migration that replaces the column without losing other data or constraints.

**Non-Goals:** converting old values (no real recipes exist yet, #19), stars or bars (#18), editing the rating (#9), filtering by it (#10).

## Decisions

**D1 Drop and add in one batch.** One `batch_alter_table("recipes")` drops `ck_recipes_kid_friendly` and `kid_friendly`, and adds `kids_favorite` (Integer, nullable) with `CheckConstraint("kids_favorite BETWEEN 0 AND 10", name="kids_favorite_range")`, named `ck_recipes_kids_favorite_range` by the convention. No `UPDATE`: the new column starts `null`. Rejected: altering the column type in place, because the old CHECK only allows enum strings.

**D2 Downgrade restores an empty column.** `downgrade()` drops `kids_favorite` and its CHECK and restores `kid_friendly` with its CHECK, `null` for all rows. Rejected: no downgrade, because the existing revision has one and a rollback needs it.

**D3 No helper in the frontend.** The views render `Kids' favorite: {{ n }}/10` behind `v-if="recipe.kids_favorite !== null"`; `kidFriendlyLabel.ts` is deleted. Rejected: a formatting helper, because the format is one template expression. The check is `!== null`, not truthiness, so 0 is shown.

**D4 Range is enforced by the database only.** The API is read-only, so the response schema uses `int | None` without a Pydantic range. Write validation comes with #9.

## Risks / Trade-offs

- [Batch recreation drops a constraint that is not reflected, e.g. `ck_recipes_effort_range`] → the migration test also asserts that `effort` 4 is still rejected after the upgrade.
- [Old `kid_friendly` values are lost] → accepted in #19; the backup `app.db.bak-<revision>` keeps them.

## Migration Plan

Deploy as usual (`git pull && docker compose up -d --build`). The first start copies `app.db` to `app.db.bak-aee96801fd95` and upgrades. Rollback: stop, restore the backup, deploy the previous image.
