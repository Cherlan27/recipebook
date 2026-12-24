## Why

Recipes are text only, so a dish cannot be recognized at a glance. The family wants one photo per recipe. Closes #4.

## What Changes

- A recipe can have one photo. It is chosen in the recipe form and uploaded, replaced or removed when the recipe is saved.
- New routes `PUT`, `GET` and `DELETE /api/recipes/{id}/photo`. The recipe answers get the field `photo`.
- The server accepts JPEG, PNG and WebP up to 15 MB and keeps only two smaller JPEG versions without metadata. The original is not kept.
- Photos are files under `RECIPEBOOK_UPLOAD_PATH`, not in the database (ADR 17). Deleting a recipe deletes its files.
- The overview shows the photo on top of the card, the recipe page above or beside the title.
- Look, texts and states follow the approved mockups in `docs/design/issue-4-recipe-photo/`.

Not included: scans and PDF, several photos, cropping, opening the photo in full size, photos in the calendar and the picker (#37).

## Capabilities

### New Capabilities
- `recipe-photo-api`: uploading, checking, storing, serving and removing the photo of a recipe.

### Modified Capabilities
- `recipe-api`: list and detail answers carry `photo`; replacing a recipe keeps its photo.
- `recipe-data-model`: recipes store the name of their photo.
- `recipe-ui`: photo in the form, on the overview and on the recipe page.
- `deployment`: the photo location is configurable and checked at startup; larger bodies on the photo address; `blob:` images in the CSP.

## Impact

- Backend: one nullable column with an Alembic migration (existing recipes stay unchanged), a photo module, a route module, a setting.
- Frontend: API client, `RecipeFormView.vue`, `RecipeListView.vue`, `RecipeDetailView.vue`, a new photo field component.
- New dependency: Pillow, with ready-made wheels for `linux/amd64` and `linux/arm64`.
- Deployment: `Dockerfile` and `docker-compose.yml` set the path inside the existing volume; no new mount. The proxy accepts 16 MB on the photo address and keeps 1 MB elsewhere. The CSP allows `blob:` images for the preview.
- Documentation: ADR 17, arc42 chapters 05, 07, 08, 09 and 11, `CLAUDE.md`.
