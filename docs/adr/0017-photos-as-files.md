# 17. Recipe photos are files, not database rows

Date: 2026-12-23

## Status

Accepted

## Context

Every recipe can have one photo (issue #4, product owner). The app runs in one Uvicorn process on a Raspberry Pi with SQLite and a bind-mounted data volume. The server accepts JPEG, PNG and WebP up to 15 MB and keeps only two smaller JPEG versions (at most 1600 px and 800 px on the longest side, no metadata, the original not kept). The family wants photos in backups that are just copies of the data folder, and a failed upload must never cost a recipe or an old photo.

## Decision

- **Photos are files under `RECIPEBOOK_UPLOAD_PATH`** (default `backend/data/photos`, in the container `/app/data/photos`, on the same persistent storage as the database). The folder is created and checked for writing at startup; when it is not usable, startup fails with an error that names the path. Rejected: a fixed path outside the volume, which photos would not survive a new container.
- **`recipes.photo` holds a random token** (32 hex characters) or `NULL`; the files are `<token>-large.jpg` and `<token>-small.jpg` directly under the upload path. Every upload gets a new token, so an address with an old token never shows a new file under the old cache rules. No part of a file name comes from the client. Rejected: the recipe id as the file name, because the browser cache then keeps the old picture; BLOBs, because they make the database and the pre-migration backup copies much larger.
- **Pillow does the image work with little memory.** Two JPEG versions, quality 82, without metadata — no EXIF and no comment: open only JPEG, PNG and WebP, where an MPO file (a JPEG with several pictures, as some phones write it) counts as a JPEG and its first picture is used; check the pixel count from the header before decoding, at most 64 million for JPEG and 16 million for PNG and WebP, which cannot be decoded in a smaller size; `draft()` for JPEG and shrink to at most 1600 px, never enlarge; only then apply the EXIF rotation, convert an embedded color profile to sRGB (a profile that cannot be read is ignored) and put transparency on white; make the 800 px version from the 1600 px one. The work runs in a worker thread behind a lock, so only one photo is decoded at a time: a 50-megapixel JPEG needs about 93 MB this way instead of the 495 MB of a full decode. Measured in the Linux container (`scripts/check-proxy.sh`): the three largest allowed photos with noise at the same time -- a progressive JPEG of 64 million pixels and a transparent PNG and a WebP of 16 million pixels each -- made the app container peak at 366 MiB (384593920 bytes) of its 512 MB, without a restart or an OOM kill. Every other failure while processing is a `422`, never a `500`; Pillow's own decompression-bomb limit must not hide the message on too many pixels. Rejected: ImageMagick or a browser-side resize, which the server cannot trust.
- **The upload is the raw request body** (`PUT /api/recipes/{id}/photo`), stopped as soon as 15 MB are exceeded; the declared content type is ignored, the content decides. Rejected: multipart (needs `python-multipart`, no use for one file) and Base64 in the recipe JSON (a third larger).
- **Order of file and database.** Upload: write new files, commit the new token, then delete the old files; if the commit fails or the recipe is gone, delete the new files. Remove and recipe delete: commit first, then delete the files. A file that cannot be deleted is logged and does not fail the request: an orphaned file is harmless, a recipe that points to a missing file is not. Rejected: files first without cleanup, which loses the old photo on every failed commit.
- **The photo address carries the token as `v`.** When `v` equals the current token, the answer is cacheable for a year (`private, immutable`); otherwise `no-store`. `v` never selects a file. Rejected: ETag negotiation, which a static `<img>` in a list cannot use effectively.

## Consequences

- Backups need the database **and** the photos folder (arc42 chapter 11); restoring only the database makes photos answer `404`, and the UI shows its placeholder.
- Photos survive a container rebuild on the volume; the folder is one of the two things to back up.
- Two uploads for one recipe at the same moment can leave one orphaned file; accepted, it costs a few hundred KB.
- Large photos need memory during the processing; the pixel limits, `draft()` and the lock keep the measured worst case at 366 MiB inside the 512 MB of the app container (ADR-16), at the price that photos upload one after another. `scripts/check-proxy.sh` uploads the largest allowed photos through the real deployment and checks that the container is not restarted or OOM-killed.