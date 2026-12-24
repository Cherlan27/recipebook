## Context

See proposal.md for the motivation. All UI rules, texts and states are in `docs/design/issue-4-recipe-photo/` (README, pages, `ux-review.md`). Constraints: one Uvicorn process on a Raspberry Pi, SQLite, cookie session on the same origin (ADR 7, 13), Caddy as proxy (ADR 16), `App.vue` re-creates the view when the path changes.

## Goals / Non-Goals

**Goals:** a failed upload never costs a recipe or an old photo; little memory and disk use on the Pi.

**Non-Goals:** resumable uploads, a progress bar, a cleanup job for orphaned files, HEIC.

## Decisions

**D1 – Files on disk, only the name in the database (ADR 17).** `recipes.photo` holds a random token (32 hex characters) or `NULL`. The files are `<token>-large.jpg` and `<token>-small.jpg` directly under `upload_path`. Every upload gets a new token. No part of a file name comes from the client. Rejected: BLOBs (large database, large backup copies before each migration), the recipe id as the name (old picture in the browser cache).

**D2 – The upload is the raw request body.** `PUT /api/recipes/{id}/photo` reads `request.stream()` and stops as soon as 15 MB (15 * 1024 * 1024 bytes) are exceeded. The declared content type is ignored; the content decides. Rejected: multipart (needs `python-multipart` and has no use for one file), Base64 in the recipe JSON (a third larger).

**D3 – Pillow makes two JPEG versions with little memory.** The app container may use 512 MB (ADR 16), and about 80 MB plus two password hashes of 64 MB are taken. Measured: decoding a 50 megapixel JPEG in full needs about 495 MB; with `draft()` and shrinking first it needs 93 MB. Measured in the Linux container (`scripts/check-proxy.sh`): the three largest allowed photos with noise at the same time -- a progressive JPEG of 64 million pixels and a transparent PNG and a WebP of 16 million pixels each -- make the app container peak at 366 MiB (384593920 bytes) of its 512 MB. So the order is: open only as JPEG, PNG or WebP (`formats=`), where a JPEG with several pictures (MPO, written by some phones) counts as JPEG and its first picture is used; check the pixel count from the header, at most 64 million for JPEG and 16 million for PNG and WebP, which cannot be decoded in a smaller size; `draft()` for JPEG; shrink to at most 1600 px, never enlarge; only then apply the EXIF rotation, convert an embedded color profile to sRGB and put transparency on white; make the 800 px version from the 1600 px one; save without any metadata, also without JPEG comments, quality 82. A color profile that cannot be read is ignored. Every other failure while processing is a `422`, never a `500`. Pillow's own limit against decompression bombs must not hide the message on too many pixels. The work runs in a worker thread, behind a lock so that only one photo is decoded at a time. 800 px, because the card shows the photo about 360 px wide and phones have two to three device pixels per CSS pixel.

**D4 – Order of file and database.** Upload: write new files, commit the new token, then delete the old files. If the commit fails or the recipe is gone (`404`), delete the new files. Removing and deleting a recipe: commit first, then delete the files. A file that cannot be deleted is logged and does not fail the request: an orphaned file is harmless, a recipe that points to a missing file is not.

**D5 – The address carries the token.** The client requests `/api/recipes/5/photo?v=<token>&size=small`. If `v` is the current token, the answer has `Cache-Control: private, max-age=31536000, immutable`, otherwise `no-store`. `v` never selects a file. So lists do not load photos again, and a new photo appears at once.

**D6 – The form saves in two steps and stays mounted.** First the recipe, then the photo. After the first step the form remembers the `id` of the stored recipe and takes a new snapshot. From then on it is an edit form (heading, `PUT`), without a route change, because that would re-create the view and lose the chosen file. A repeated save sends the recipe only if a field changed, then the photo. The login dialog during the upload uses the same path.

**D7 – A component `RecipePhotoField.vue`** holds the preview, the buttons and the checks of type and size in the browser. Its model is `{ kind: 'keep' } | { kind: 'new', file } | { kind: 'remove' }`. The preview uses `URL.createObjectURL` and releases the address when the file changes or the component goes away. The input has `accept` but no `capture`, so the phone offers camera and gallery where it supports both.

**D8 – Tests write only to temporary folders.** An automatic pytest fixture points `settings.upload_path` to `tmp_path`; `checkUi.mjs` sets `RECIPEBOOK_UPLOAD_PATH` next to its temporary database. Test images are generated with Pillow in the tests.

**D9 – Limits of the proxy (ADR 16, D8 and D10).** Caddy accepts 16 MB on `/api/recipes/<number>/photo` and still 1 MB everywhere else. The app checks the session before it reads the photo body, so strangers cannot fill its memory. The limit of 30 seconds per body stays for all addresses: Caddy sets it only for the whole server, and it protects against slow uploads. A photo of 5 MB needs about 1.4 Mbit/s, one of 15 MB about 4 Mbit/s; below that the form offers "Try again". Rejected: a longer limit for all addresses, shrinking in the browser (more code, and the server has to check anyway).

**D10 – The CSP allows `blob:` for images only.** `img-src 'self' data: blob:`; the preview in the form needs it. Rejected: reading the file as a `data:` address (a third more memory on the phone).

## Risks / Trade-offs

- [A photo at the limit and two logins at the same moment come close to the memory limit of the container] → smaller decoding, pixel limits, one photo at a time; checked in a container with the real limit.
- [A slow mobile connection does not finish a large photo in 30 seconds] → the recipe is saved, and the photo can be sent again later.
- [Two uploads for one recipe at the same moment can leave an orphaned file] → accepted, costs a few hundred KB.
- [Restoring an older database copy can point to deleted photos] → `GET` answers `404`, and the UI shows the placeholder. arc42 chapter 11 says that a backup needs the database and the photos.
- [Some Android versions offer only the gallery for this kind of input] → checked on a real phone in the verification.
