# mockup-ux-review Specification

## Purpose
Lets the product owner have static HTML mockups rendered and reviewed for UX problems before implementation, and decide on each suggestion before any mockup changes.

## Requirements

### Requirement: Mockup pages are rendered at three widths
The screenshot command SHALL take one mockup folder and render every `.html` file directly in it at the widths 390, 768 and 1280 px, each as a full-page PNG. It SHALL write them to `.ux-review/<folder-name>/<page>-<width>.png` in the repository root, replacing older files of the same name. Files in subfolders SHALL be ignored.

#### Scenario: Folder with two pages
- **GIVEN** a folder `mockups-x` with `overview.html` and `detail.html`
- **WHEN** the screenshot command runs for `mockups-x`
- **THEN** it plans and writes exactly `overview-390.png`, `overview-768.png`, `overview-1280.png`, `detail-390.png`, `detail-768.png` and `detail-1280.png` under `.ux-review/mockups-x/`
- Verified by a Vitest test of the planned file list, and manually by one real run on `docs/design/issue-18-recipe-styling`.

### Requirement: Tab states are rendered too
For a page with ARIA tabs (`role="tab"`), the screenshot command SHALL additionally select each tab after the first, one at a time, and write `<page>-<width>-tab-<n>.png`, where `<n>` counts tabs from 1 in document order. Tabs that are not visible at a width SHALL be skipped at that width.

#### Scenario: Detail page with two tabs on a phone
- **GIVEN** `detail.html` has two visible tabs at 390 px
- **WHEN** the screenshot command runs
- **THEN** it also writes `detail-390-tab-2.png` showing the second tab's panel
- **AND** it writes no tab file for 1280 px when the tabs are hidden there
- Verified by a Vitest test of the tab file naming, and manually by the real run on `docs/design/issue-18-recipe-styling`.

### Requirement: Invalid input stops the screenshot command
The screenshot command SHALL stop with a message naming the problem and a non-zero exit code, and write no file, when no folder is given, the folder does not exist, or it holds no `.html` file.

#### Scenario: Folder does not exist
- **WHEN** the screenshot command runs for `docs/design/missing`
- **THEN** it reports that `docs/design/missing` does not exist
- **AND** exits with a non-zero code and writes no file
- Verified by Vitest tests for the missing folder, the empty folder, and the missing argument.

### Requirement: The default check needs no browser
`make check`, CI and the Docker build SHALL pass without a Playwright browser being installed. Rendering SHALL run only when the screenshot command is called.

#### Scenario: Check on a fresh clone
- **GIVEN** a clone where only `npm ci` ran in `frontend/` and no browser was downloaded
- **WHEN** `make check` runs
- **THEN** it passes
- Verified manually: the CI run of the pull request passes (CI never installs a browser).

### Requirement: A UX review writes decidable findings
A UX review of a mockup folder SHALL write `<folder>/ux-review.md`, change no other tracked file, and commit only that file with the message `docs: UX review of mockups (#<issue>)`. Each finding SHALL have a number, a severity (`CRITICAL`, `MAJOR`, `MINOR` or `IDEA`), its source (a persona scenario or a named rule), evidence (a screenshot file and the page area), the problem, one concrete suggestion and the line `Decision: pending`. Findings SHALL be ordered from most to least severe, and there SHALL be at most 15. Decisions already recorded in the mockup README SHALL only be challenged with a concrete, evidenced drawback.

#### Scenario: Review of the #18 mockups
- **WHEN** the UX review runs on `docs/design/issue-18-recipe-styling`
- **THEN** `docs/design/issue-18-recipe-styling/ux-review.md` exists with findings in the format above
- **AND** the new commit contains only that file and `git status` is clean
- Verified manually by this run on branch `issue-18-recipe-styling` after #22 is merged (Definition of Done of #22).

### Requirement: Apply changes only adopted findings
Applying a UX review SHALL stop and list the open findings, changing nothing, while any finding has `Decision: pending`. Otherwise it SHALL change only the mockup files in the folder (and its README where a recorded decision changes) for findings with `Decision: adopt`, add `Outcome: done – <one sentence>` to each of them, leave `skip` findings untouched, and commit with the message `docs: apply UX review to mockups (#<issue>)`. It SHALL never change application code.

#### Scenario: One finding still pending
- **GIVEN** `ux-review.md` has finding 3 with `Decision: pending`
- **WHEN** the review is applied
- **THEN** it reports finding 3 as open and changes no file
- Verified manually on the #18 mockups (after #22 is merged).

#### Scenario: Adopted and skipped findings
- **GIVEN** finding 1 is `adopt` and finding 2 is `skip`
- **WHEN** the review is applied
- **THEN** the mockups change for finding 1 only, finding 1 gets an `Outcome:` line, finding 2 is unchanged
- **AND** one commit `docs: apply UX review to mockups (#18)` contains only files of the mockup folder
- Verified manually on the #18 mockups after the human has decided (after #22 is merged).
