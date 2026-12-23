## Context

See proposal.md for the motivation. All UI rules, texts and states are in `docs/design/issue-4-recipe-photo/` (README, pages, `ux-review.md`). Constraints: one Uvicorn process on a Raspberry Pi, SQLite, cookie session on the same origin (ADR 7, 13), `App.vue` re-creates the view when the path changes.

## Goals / Non-Goals

**Goals:** a failed upload never costs a recipe or an old photo; little memory and disk use on the Pi.

**Non-Goals:** resumable uploads, a progress bar, a cleanup job for orphaned files, HEIC.

## Decisions

**D1 – Files on disk, only the name in the database (ADR 16).** `recipes.photo` holds a random token (32 hex characters) or `NULL`. The files are `<token>-large.jpg` and `<token>-small.jpg` directly under `upload_path`. Every upload gets a new token. No part of a file name comes from the client. Rejected: BLOBs (large database, large backup copies before each migration), the recipe id as the name (old picture in the browser cache).

**D2 – The upload is the raw request body.** `PUT /api/recipes/{id}/photo` reads `request.stream()` and stops as soon as 15 MB (15 * 1024 * 1024 bytes) are exceeded. The declared content type is ignored; the content decides. Rejected: multipart (needs `python-multipart` and has no use for one file), Base64 in the recipe JSON (a third larger).

**D3 – Pillow makes two JPEG versions.** Order: open only as JPEG, PNG or WebP; check the pixel count from the header (at most 64 million) before decoding; apply the EXIF rotation; convert to sRGB if a color profile is embedded; put transparency on white; shrink to at most 1600 px and 800 px on the longest side, never enlarge; save without metadata, quality 82. The work runs in a worker thread, behind a lock so that only one photo is in memory at a time. 800 px, because the card shows the photo about 360 px wide and phones have two to three device pixels per CSS pixel.

**D4 – Order of file and database.** Upload: write new files, commit the new token, then delete the old files. If the commit fails or the recipe is gone (`404`), delete the new files. Removing and deleting a recipe: commit first, then delete the files. A file that cannot be deleted is logged and does not fail the request: an orphaned file is harmless, a recipe that points to a missing file is not.

**D5 – The address carries the token.** The client requests `/api/recipes/5/photo?v=<token>&size=small`. If `v` is the current token, the answer has `Cache-Control: private, max-age=31536000, immutable`, otherwise `no-store`. `v` never selects a file. So lists do not load photos again, and a new photo appears at once.

**D6 – The form saves in two steps and stays mounted.** First the recipe, then the photo. After the first step the form remembers the `id` of the stored recipe and takes a new snapshot. From then on it is an edit form (heading, `PUT`), without a route change, because that would re-create the view and lose the chosen file. A repeated save sends the recipe only if a field changed, then the photo. The login dialog during the upload uses the same path.

**D7 – A component `RecipePhotoField.vue`** holds the preview, the buttons and the checks of type and size in the browser. Its model is `{ kind: 'keep' } | { kind: 'new', file } | { kind: 'remove' }`. The preview uses `URL.createObjectURL` and releases the address when the file changes or the component goes away. The input has `accept` but no `capture`, so the phone offers camera and gallery where it supports both.

**D8 – Tests write only to temporary folders.** An automatic pytest fixture points `settings.upload_path` to `tmp_path`; `checkUi.mjs` sets `RECIPEBOOK_UPLOAD_PATH` next to its temporary database. Test images are generated with Pillow in the tests.

## Risks / Trade-offs

- [Large photos need much memory: 64 million pixels are about 200 to 260 MB] → pixel limit, lock, one at a time.
- [Two uploads for one recipe at the same moment can leave an orphaned file] → accepted, costs a few hundred KB.
- [Restoring an older database copy can point to deleted photos] → `GET` answers `404`, and the UI shows the placeholder. arc42 chapter 11 says that a backup needs the database and the photos.
- [Some Android versions offer only the gallery for this kind of input] → checked on a real phone in the verification.
