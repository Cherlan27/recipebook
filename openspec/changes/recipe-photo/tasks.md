Every task is test first: write the failing test (pytest with `TestClient`, Vitest with `mountWithPrimeVue` and mocked `fetch`), then the minimal code, then refactor. The mockups in `docs/design/issue-4-recipe-photo/` (README, pages, `ux-review.md`) are the reference for texts, layout and states. Generate test images with Pillow in the tests; commit no photos. Commit after each group. Group 8 needs Chromium for Playwright, task 9.3 needs Docker.

## 1. Decision record

- [x] 1.1 Write `docs/adr/0016-photos-as-files.md` (Status "Accepted"): files on disk with a random name, only smaller versions, Pillow, order of file and database, rejected alternatives (design D1 to D5).

## 2. Storage

- [x] 2.1 Setting `upload_path` in `app/core/config.py` (default `backend/data/photos`), created and checked for writing at startup next to `init_db()`; automatic fixture in `conftest.py` that points it to `tmp_path` (design D8); `backend/data/photos/` in `.gitignore`. Scenarios "Deployment supplies a photo location", "Photo location is not usable".
- [x] 2.2 Nullable column `Recipe.photo` with an Alembic revision; scenario "Upgrade of a database with recipes"; the drift test stays green.

## 3. Image processing

- [x] 3.1 `uv add pillow`. Module `app/photos/images.py`: bytes in, two JPEG versions out, own error classes (design D3). Scenarios "Accepted formats", "Large photo", "Small photo", "Rotated photo with a location". Also test an embedded color profile and transparency on white.
- [x] 3.2 Scenarios "Other content with an image type", "Damaged image", "Too many pixels" on the module. The last one proves that nothing is decoded.
- [x] 3.3 Module `app/photos/storage.py`: write both versions under a new token, delete a token, path of a version; a failed delete is logged (design D1, D4).

## 4. Photo API

- [x] 4.1 `app/api/routes/photos.py` in the protected router: `PUT` with the size limit while reading (design D2) and the work in a worker thread behind a lock. Scenarios "First photo", "Photo is replaced", "Unknown recipe", "Too large", and the answers for "Accepted formats", "Other content with an image type", "Damaged image", "Too many pixels". Also test that a failed commit leaves no new file and keeps the old photo (design D4).
- [x] 4.2 `GET` with `size` and `v`: scenarios "Both sizes", "Caching", "No photo"; also a missing file and an invalid `size`.
- [x] 4.3 `DELETE` and the deletion with the recipe: scenarios "Photo is removed", "Recipe with a photo is deleted", "File cannot be deleted".
- [x] 4.4 `photo` in `RecipeListItem`: scenarios "Recipes with and without a photo", "Recipe with a photo is replaced".
- [x] 4.5 Scenario "Without a session": the existing protection test covers the new routes; extend it if it does not.

## 5. API client

- [x] 5.1 `frontend/src/api/recipes.ts`: `photo` in the types, `photoUrl(recipe, size)` with `v` (design D5), `uploadPhoto(id, file)` with an own error class for `413`, `415` and `422` that carries a text for the user, `removePhoto(id)`; `401`, `404` and an unreachable backend as in the other calls.

## 6. Showing photos

- [x] 6.1 Overview: scenarios "Recipes with and without a photo", "No recipe has a photo", "Photo cannot be loaded on the overview"; styles from `photo.css`; images load lazily.
- [x] 6.2 Recipe page: scenarios "Landscape and portrait photo", "Recipe without a photo", "Photo cannot be loaded on the recipe page"; styles from `photo.css`.

## 7. Form

- [x] 7.1 `RecipePhotoField.vue` (design D7): the four states with their buttons and texts; scenarios "New photo is undone", "File too large", "Wrong file type", "Suitable file after an error". Test that object URLs are released and that the same file can be chosen again after an error.
- [x] 7.2 Saving in two steps (design D6): scenarios "Photo for a new recipe", "Photo is removed", "Leaving with a chosen photo".
- [x] 7.3 Scenarios "Upload fails and is repeated", "Field is changed before the repeated save", "Server refuses the photo", "Leave without photo", "Session ends before the upload". The existing scenario "Double tap" stays green, also during the upload.

## 8. Browser checks

- [x] 8.1 `checkUi.mjs` sets `RECIPEBOOK_UPLOAD_PATH` in its temporary folder. New `frontend/ui-checks/photo.check.mjs` with images made in the browser (canvas): scenarios "Layout at each width", "Landscape and portrait photo", "Recipes with and without a photo", "No recipe has a photo", "Photo for a new recipe", "File too large" (focus and role), contrast of the new texts.

## 9. Deployment and documentation

- [x] 9.1 `RECIPEBOOK_UPLOAD_PATH=/app/data/photos` in `Dockerfile` and `docker-compose.yml`.
- [x] 9.2 arc42 chapters 05 (modules, component), 07 (photo folder in the volume), 08 (order of file and database, caching), 09 (ADR 16), 11 (backup needs database and photos, orphaned files); `README.md` (setting, backup); `CLAUDE.md` (`app/photos/`, setting).
- [x] 9.3 Needs Docker: build the image, start it with a temporary data folder and a free port, create an account with `app.cli`, upload a photo, recreate the container, and check that the photo is still served. Remove container and folder afterwards.

## 10. Verification

- [x] 10.1 Run `make check`; it passes twice in a row.
- [x] 10.2 Run `make check-ui`; it passes.

After the merge, by the product owner: scenarios "Photo survives a new container" (Raspberry Pi) and "Manual acceptance of the photos".
