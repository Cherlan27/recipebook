Every code task is test first: write the failing Vitest test, then the minimal code, then refactor. Tests of the planning module use `// @vitest-environment node` and a temporary folder; they need no browser.

## 1. Architecture decision

- [x] 1.1 Write `docs/adr/0010-playwright-for-design-screenshots.md` (Status Accepted, Context, Decision, Consequences) per design D1 and D3, in the style of ADR 0005. Add it to `docs/arc42/adoc/09_architecture_decisions.adoc` and add the screenshot script as a development tool where arc42 lists dev tooling (check `04_solution_strategy.adoc` and `08_concepts.adoc`; change only what applies).

## 2. Screenshot planning module

- [x] 2.1 Scenario "Folder with two pages" (mockup-ux-review): test that planning a folder `mockups-x` with `overview.html`, `detail.html`, a `mockup.css` and a subfolder with `inner.html` yields exactly the six PNG paths under `<repo>/.ux-review/mockups-x/`; implement page discovery and naming in `frontend/scripts/screenshotPlan.mjs` (design D2, D5).
- [x] 2.2 Scenario "Detail page with two tabs on a phone" (naming part): test that the tab file name for page `detail`, width 390, tab 2 is `detail-390-tab-2.png`; implement it in the same module.
- [x] 2.3 Scenario "Folder does not exist" and requirement "Invalid input stops the screenshot command": tests for a missing argument, a missing folder and a folder without `.html` files, each giving an error that names the problem; implement the checks in the same module.

## 3. Screenshot command

- [x] 3.1 Add the dev dependency `playwright` (1.66.x, `npm install --save-dev --prefix frontend playwright`) and the script `"screenshot": "node scripts/screenshot.mjs"` to `frontend/package.json`; add `.ux-review/` to `.gitignore`. Confirm `npm ci` downloads no browser (design D1).
- [x] 3.2 Write `frontend/scripts/screenshot.mjs`: use the planning module, render each page full-page with headless Chromium at each width (wait for `networkidle`, timeout tolerated), then click each visible tab after the first (design D4) and write the tab file; print the written paths; on a planning error print the message and exit with code 1. Needs the external tool Chromium: run `npx --prefix frontend playwright install chromium` once.

## 4. Skill and contributor docs

- [x] 4.1 Write `.claude/skills/ux-review/SKILL.md` (frontmatter `name: ux-review`, a `description` that says when to use it): the two steps `review <folder>` and `apply <folder>` exactly as the requirements "A UX review writes decidable findings" and "Apply changes only adopted findings" say; the six review steps from issue #22 (context, render with `npm --prefix frontend run screenshot -- <folder>`, persona scenarios, systematic checks, rating with at most 15 findings, output); the four personas from issue #22; the finding block format per design D6; the one-time Chromium install; the rule that the skill never changes app code.
- [x] 4.2 In `CONTRIBUTING.md` (refinement paragraph) and `CLAUDE.md` (Workflow list) add one short line each: mockups for UI issues live under `docs/design/<issue-folder>/`, and `/ux-review` runs on them during refinement, before propose.

## 5. Verification

- [x] 5.1 Run `make check` twice in a row; both pass.
- [x] 5.2 Manual check for the scenarios "Folder with two pages" and "Detail page with two tabs on a phone": run `npm --prefix frontend run screenshot -- ../recipebook-worktrees/issue-18-recipe-styling/docs/design/issue-18-recipe-styling` from the worktree root; check that `.ux-review/issue-18-recipe-styling/` holds the six page files plus `detail-390-tab-2.png` and `detail-768-tab-2.png`, no tab file for 1280, and that `git status` is clean.

Notes (human steps, not worker tasks): scenario "Check on a fresh clone" is verified by the CI run of the PR. Scenarios "Review of the #18 mockups", "One finding still pending" and "Adopted and skipped findings" are verified after merge by running `/ux-review` on branch `issue-18-recipe-styling`.
