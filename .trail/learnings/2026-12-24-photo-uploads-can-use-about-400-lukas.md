---
title: "Photo uploads can use about 400 of the 512 MB, so do not raise the photo limits without measuring in the Linux container"
author: Lukas
date: 2026-12-24
branch: issue-4-recipe-photo
cost: { minutes: 7, tokens: 204428 }
id: l-9c7903f0
scope: repo
status: active
src: agent
touches:
  - openspec/changes/archive/2026-12-24-recipe-photo/.openspec.yaml
  - openspec/changes/archive/2026-12-24-recipe-photo/design.md
  - openspec/changes/archive/2026-12-24-recipe-photo/proposal.md
  - openspec/changes/archive/2026-12-24-recipe-photo/review.md
  - openspec/changes/archive/2026-12-24-recipe-photo/specs/deployment/spec.md
  - openspec/changes/archive/2026-12-24-recipe-photo/specs/recipe-api/spec.md
  - openspec/changes/archive/2026-12-24-recipe-photo/specs/recipe-data-model/spec.md
  - openspec/changes/archive/2026-12-24-recipe-photo/specs/recipe-photo-api/spec.md
  - openspec/changes/archive/2026-12-24-recipe-photo/specs/recipe-ui/spec.md
  - openspec/changes/archive/2026-12-24-recipe-photo/tasks.md
---

## Decided
- The pixel and size limits for photos stay as they are. The three largest allowed photos sent at once peak at 366 to 400 MiB; the value varies between runs.
- If something changes in the form while the photo is being sent, the form stays open instead of locking its fields.
- When removing a photo fails, the message still talks about an upload. The product owner accepted this, because it is rare and "Try again" works.

## Tried and ruled out
- Checking the memory with one plain two-color JPEG: it passed, but proved nothing. The earlier worst case of 223 MB was too low; WebP needed the most memory.

## Watch out
- Use images with noise, in all three formats, at the same time. Build them outside the limited container, because building them needs more memory than the app may use.
- The peak was measured on the development machine, not on the Raspberry Pi.

In the code: `scripts/check-proxy.sh` (`build_test_photos`, `check_largest_photos_in_container`), `backend/app/photos/images.py`, `frontend/src/views/RecipeFormView.vue` (`savePhoto`, `save`). Git Bash rewrites container paths such as `/sys/fs/cgroup/memory.peak`; wrap the command in `sh -c`.
