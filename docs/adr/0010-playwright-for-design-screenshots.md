# 10. Use Playwright for design screenshots

Date: 2026-12-22

## Status

Accepted

## Context

Mockups under `docs/design/` are static HTML. The UX review (issue #22) needs screenshots of them at phone, tablet and desktop width, including tab states. CI and the Docker build run `npm ci` and must not download a browser.

## Decision

Use the `playwright` library (not `@playwright/test`) as a frontend dev dependency. The script `npm run screenshot -- <folder>` renders a mockup folder with headless Chromium. Screenshots go to `.ux-review/` at the repository root, which is git-ignored.

## Consequences

- `playwright` has no install script, so `npm ci` downloads no browser. Each developer runs `npx playwright install chromium` once before the first screenshot.
- Rendering is not part of `make check`, CI or the Docker build.
- Vitest (ADR-5) stays the only test runner; `@playwright/test` would add a second one that nothing needs.
- Claude in Chrome was rejected because it needs the user's browser running.
- Screenshots are not committed; they are regenerated on demand, so review findings cite file names only.
