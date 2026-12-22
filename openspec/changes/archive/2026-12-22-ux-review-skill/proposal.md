## Why

Mockups are approved before implementation (first for #18), but nothing checks them for UX problems. Only `review-change` exists, and it reviews code against the spec. A project skill that reviews mockups and lets the human decide on each suggestion closes this gap before a design is built. Closes #22.

## What Changes

- New project skill `.claude/skills/ux-review/` with two steps: `review <folder>` writes numbered findings to `<folder>/ux-review.md`; `apply <folder>` implements only findings the human marked `adopt` and commits.
- New screenshot script `frontend/scripts/screenshot.mjs` (`npm run screenshot -- <folder>`): renders every HTML page of a mockup folder at 390, 768 and 1280 px with headless Playwright.
- New dev dependency `playwright` in the frontend; browser download stays a manual one-time step and is not part of `npm ci`, CI or the Docker build.
- `.ux-review/` (screenshots) is git-ignored.
- ADR 0010 for Playwright; arc42 chapter 09 lists it.
- `CONTRIBUTING.md` and `CLAUDE.md` say when the skill runs (refinement, before propose).

## Capabilities

### New Capabilities
- `mockup-ux-review`: rendering mockups to screenshots and the review/apply contract of the UX review skill (findings format, human decision, apply only adopted findings).

### Modified Capabilities
- none

## Impact

- `frontend/package.json`, `frontend/package-lock.json`: dev dependency `playwright`, script `screenshot`.
- New: `frontend/scripts/screenshot.mjs`, its Vitest test, `.claude/skills/ux-review/SKILL.md`, `docs/adr/0010-playwright-for-design-screenshots.md`.
- Changed: `.gitignore`, `docs/arc42/adoc/09_architecture_decisions.adoc`, `CONTRIBUTING.md`, `CLAUDE.md`.
- No app code, API or database change. `make check` must stay free of browser downloads.
