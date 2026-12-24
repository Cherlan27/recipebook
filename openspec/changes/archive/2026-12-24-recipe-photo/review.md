# Review: recipe-photo

## Round 1

Base `origin/main` @ 6d8d7eb · Head 297a0a0 · 2026-12-24 · Reviewer: claude/opus

### Summary
The API, the two-step save, the access control and the layout do what the specs ask. Two proxy scenarios of the deployment spec are ticked but not really checked, most of all the largest photos in the container (R1). The other findings are small.

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ 282 backend, 474 frontend, build, 13 openspec items |
| `make check-ui` | ✅ 125 checks; own screenshots of overview and recipe page at 390, 768 and 1280 px look right |
| `make check-proxy` | not run here (the coordinator runs it); script read |
| `trail check` | ❌ 1 conflict, `style.css:1571`: false alarm, the color is for the placeholder icon, not a button. Say so in the PR description |

### Findings

#### R1 · MAJOR · `scripts/check-proxy.sh:237`
The scenario "Largest photos in the container" asks for a progressive JPEG (64 MP), a transparent PNG (16 MP) and a WebP (16 MP) at the same time. The check sends one baseline JPEG of two colors, alone. "Photo through the proxy" (line 207) asks for more than 1 MB but sends 2529 bytes, so it also passes with the old 1 MB limit. Task 11.4 is a false tick.
The gap matters: `make_versions` on noisy images peaked at 239 MB (JPEG), 194 MB (PNG) and 324 MB (WebP) for the whole process (Windows commit size, 19 to 28 MB before; Linux can differ). ADR 17 calls 223 MB the worst case. With the app and two logins, WebP can come near 512 MB.
Fix: send the three files in parallel, with noise, and a photo clearly above 1 MB in the first check. If the container is killed, lower the WebP limit. Correct the number in ADR 17 and arc42 09.

- Recommendation: fix — a required scenario is not verified, and the untested format needs the most memory
- Decision: fix
- Status: fixed — the check sends the three noisy photos at the same time and the photo of the first check is 2.1 MB; measured in the Linux container: the app container peaked at 393 MiB (412999680 bytes) of 512 MB, no restart, no OOM kill; the numbers are in ADR 17, arc42 09 and design D3

#### R2 · MINOR · `backend/app/api/routes/photos.py:79`
Only a failed `commit` removes the new files. When the database is locked, the `UPDATE` in line 81 fails first, outside the `try`, and both files stay. When the disk is full, the large file stays without the small one, and every retry can add more. Design D4 promises the cleanup.
Proof: a probe test with `BEGIN IMMEDIATE` on a second connection left 2 files; one with `OSError(28)` on the small file left 1. The existing test only replaces `commit`.
Fix: put `write_versions`, `execute` and `commit` into the same `try`; test both cases.

- Recommendation: fix — a few lines, and the design asks for it
- Decision: fix
- Status: fixed — write, execute and commit share one try; both cases have a test

#### R3 · MINOR · `frontend/src/views/RecipeFormView.vue:370`
Input typed during the upload is lost without a question. The fields stay editable while the photo is sent, which can take up to 30 seconds. After the upload the form sets `savedOk` and leaves, although `fieldsDirty` is true.
Proof: a probe test typed into "Steps" during the upload; the route changed to `/recipes/9`, with no `PUT` of the recipe and no discard question.
Fix: lock the fields while `saving` is true, or stay in the form when `fieldsDirty` is true after the upload.

- Recommendation: fix — silent loss of input, and the upload makes the time window long
- Decision: fix
- Status: fixed — the form stays when a field changed during the upload and the next save sends the recipe again. Correction after the review: the open form takes the photo token from the upload answer, and a photo choice made during the upload stays open and is sent by the next save

#### R4 · MINOR · `backend/app/photos/images.py:114`
Some PNG files are stored with wrong colors or rough edges.
(a) With transparency, `alpha_composite` drops the color profile, so it is never converted (design D3). Probe with swapped red and green primaries: RGB gives (80, 200, 40), RGBA stays (199, 80, 40). The profile test embeds sRGB, so it passes without any conversion.
(b) A palette PNG above 1600 px is shrunk without smoothing: a fine black and white pattern became all black, the same image as RGB became grey 128.
(c) A 16-bit grey PNG becomes white: value 30000 of 65535 gave 255.
Fix: read the profile before the composite; convert palette images before `thumbnail`; scale 16-bit grey to 8 bit. Test with a profile that is not sRGB.

- Recommendation: fix — (a) breaks the design; (b) and (c) are rare, defer them if the fix costs too much memory
- Decision: fix
- Status: fixed — the profile is read before the composite, palette and 16-bit grey images are normalized before the thumbnail, with a non-sRGB profile in the test. Note: (b) did not reproduce with the pinned Pillow 13.0.0 (its thumbnail smooths palette images); the normalization keeps the smoothing guaranteed on any Pillow

#### R5 · MINOR · `frontend/src/views/RecipeFormView.vue:321`
When removing a photo fails, the form talks about an upload: "The recipe is saved, but the photo is not. The upload did not work. Try again, or leave without the photo." The button "Leave without photo" then opens a recipe that still has its photo. While removing, the save button also says "Uploading photo …". The mockups and the spec have no text for this case.
Proof: probe test with a rejected `DELETE`; the button text was read in the code.

- Recommendation: decide — new user texts need the product owner
- Option A: own texts for the removal, e.g. "The recipe is saved, but the photo was not removed" and "Leave and keep photo" — the user knows the real state / new texts and a spec change
- Option B: keep it — rare, and "Try again" works / the message is wrong when it happens
- Decision: skip (option B, chosen by the product owner on 2026-12-24)
- Status: open

### Nits
- N1 · `frontend/ui-checks/photo.check.mjs:144` — the scenario also says that the names in one row are aligned; no check measures it. My probe did: they are aligned.
  - Decision: fix
  - Status: fixed — the overview check measures the two name lines at 1280 px
- N2 · `frontend/src/components/RecipePhotoField.vue:136` — the error of a refused file stays visible after "Undo", "Keep photo" or "Remove photo"; clear `photoError` there.
  - Decision: fix
  - Status: fixed — `setChoice` clears the error; one test covers the three buttons
