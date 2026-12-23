# 16. Recipe photos are files, not database rows

Date: 2026-12-23

## Status

Accepted

## Context

Every recipe can have one photo (issue #4, product owner). The app runs in one Uvicorn process on a Raspberry Pi with SQLite and a bind-mounted data volume. The server accepts JPEG, PNG and WebP up to 15 MB and keeps only two smaller JPEG versions (at most 1600 px and 800 px on the longest side, no metadata, the original not kept). The family wants photos in backups that are just copies of the data folder, and a failed upload must never cost a recipe or an old photo.

## Decision

- **Photos are files under `RECIPEBOOK_UPLOAD_PATH`** (default `backend/data/photos`, in the container `/app/data/photos`, on the same persistent storage as the database). The folder is created and checked for writing at startup; when it is not usable, startup fails with an error that names the path. Rejected: a fixed path outside the volume, which photos would not survive a new container.
- **`recipes.photo` holds a random token** (32 hex characters) or `NULL`; the files are `<token>-large.jpg` and `<token>-small.jpg` directly under the upload path. Every upload gets a new token, so an address with an old token never shows a new file under the old cache rules. No part of a file name comes from the client. Rejected: the recipe id as the file name, because the browser cache then keeps the old picture; BLOBs, because they make the database and the pre-migration backup copies much larger.
- **Pillow does the image work.** Two JPEG versions, quality 82, without metadata: check the format and the pixel count (at most 64 million) from the header before decoding, apply the EXIF rotation, convert an embedded color profile to sRGB, put transparency on white, shrink to at most 1600 px and 800 px on the longest side, never enlarge. The work runs in a worker thread behind a lock, so only one photo is decoded at a time (about 200 to 260 MB for the pixel limit). Rejected: ImageMagick or a browser-side resize, which the server cannot trust.
- **The upload is the raw request body** (`PUT /api/recipes/{id}/photo`), stopped as soon as 15 MB are exceeded; the declared content type is ignored, the content decides. Rejected: multipart (needs `python-multipart`, no use for one file) and Base64 in the recipe JSON (a third larger).
- **Order of file and database.** Upload: write new files, commit the new token, then delete the old files; if the commit fails or the recipe is gone, delete the new files. Remove and recipe delete: commit first, then delete the files. A file that cannot be deleted is logged and does not fail the request: an orphaned file is harmless, a recipe that points to a missing file is not. Rejected: files first without cleanup, which loses the old photo on every failed commit.
- **The photo address carries the token as `v`.** When `v` equals the current token, the answer is cacheable for a year (`private, immutable`); otherwise `no-store`. `v` never selects a file. Rejected: ETag negotiation, which a static `<img>` in a list cannot use effectively.

## Consequences

- Backups need the database **and** the photos folder (arc42 chapter 11); restoring only the database makes photos answer `404`, and the UI shows its placeholder.
- Photos survive a container rebuild on the volume; the folder is one of the two things to back up.
- Two uploads for one recipe at the same moment can leave one orphaned file; accepted, it costs a few hundred KB.
- Large photos need memory during the resize; the pixel limit and the lock keep it bounded, at the price that photos upload one after another.