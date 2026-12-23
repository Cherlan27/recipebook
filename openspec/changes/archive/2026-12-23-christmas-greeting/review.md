# Review: christmas-greeting

## Round 1

Base `origin/main` @ a70dbfc · Head b7e8665 · 2026-12-23 · Reviewer: claude/opus

### Summary
No findings that need a fix. Every scenario is implemented and has a unit test or a browser check, and the screenshots match the mockup at 390 and 1280 px. The PR text must explain one false positive of `trail check`.

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ 201 backend tests, 430 frontend tests, build, 12 openspec items (one run) |
| `make check-ui` | ✅ 116 checks |
| `trail check` | ⚠️ exit 1, 1 conflict: `style.css:1567` "sage button color". False positive: the rejected color is classic sage `#9caf88` with white text; the greeting uses sage-700 `#3d5439`, white on it has 8.3:1. Say so in the PR text |
| Screenshots `greeting-*.png` (all four sizes) | ✅ nothing cut off, both buttons visible |
| Own browser probes (built app, mocked API, clock 24 Dec 2026) | ✅ see below |

Probed, no finding:
- 320 x 256 px: the greeting scrolls, the Santa and "Don't show again today" are reachable, nothing scrolls sideways.
- Enter still held down after the login (no key repeat): the greeting stays open.
- Page change and Back under the open greeting: it stays open; after Escape the page scrolls again.
- Session expires while the greeting is open: the login page is free of it. After the login it appears again, because it was never closed; the spec allows this.

Read, no finding: native `<dialog>` instead of the PrimeVue `Dialog` is recorded in design D3, and ADR-11 uses PrimeVue only where it adds behavior. No test is deleted or loosened, and no dependency, backend or deployment file changes.

### Findings
None.

### Nits
- N1 · `openspec/changes/christmas-greeting/specs/christmas-greeting/spec.md`, "Content and closing": a comma is missing after "Hoho, Merry Christmas" (`the heading "…" the button "Continue"`). Fix it before the archive copies it to the main specs.
