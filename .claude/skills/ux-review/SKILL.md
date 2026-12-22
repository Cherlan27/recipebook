---
name: ux-review
description: Use during refinement of a UI issue, before propose, to review static HTML mockups for UX problems (`/ux-review <folder>`), or to implement the findings the human adopted (`/ux-review apply <folder>`).
---

# UX review of mockups

Two steps, chosen by the first argument:

- `/ux-review <folder>`: **review** the mockups and write `<folder>/ux-review.md`.
- `/ux-review apply <folder>`: **apply** the findings the human adopted.

`<folder>` holds static HTML mockups, for example `docs/design/<issue-folder>/`.

**Never change application code** (`frontend/`, `backend/`), in neither step.

## Render

```
npm --prefix frontend run screenshot -- <folder>
```

It writes `.ux-review/<folder-name>/<page>-<width>.png` (390, 768 and 1280 px, full page) and `<page>-<width>-tab-<n>.png` for each further visible tab. Delete `.ux-review/<folder-name>/` first, so no old image remains.

Once per machine: `npx --prefix frontend playwright install chromium`. In a fresh worktree, run `npm ci --prefix frontend` first. If rendering fails, report it and stop. Do not review from the source alone.

## Review

If `ux-review.md` exists and holds a decision other than `pending` without an `Outcome:` line, ask before you replace it.

1. **Context.** Read the mockup README, the linked issue with its acceptance criteria, and the personas below. Challenge a decision recorded in the README (for example PrimeVue, light mode only) only with a concrete drawback that you can show.
2. **Render.** Look at every screenshot. Read the HTML and CSS. A fallback font in a screenshot means the web font did not load; note it.
3. **Scenarios.** For each persona, walk through 1 or 2 tasks step by step. Where the persona gets stuck, write a finding.
4. **Systematic checks.**
   - Nielsen's 10 usability heuristics.
   - Accessibility (WCAG AA): contrast, target size at least 44 px, keyboard, screen reader labels.
   - Behavior at each width.
   - States: empty, error, loading, missing values, long names.
   - Consistency with the design tokens and PrimeVue components.
   - Texts and labels.
5. **Rate.** Severity is `CRITICAL`, `MAJOR`, `MINOR` or `IDEA`. Merge duplicates. Keep at most 15 findings, the most severe first.
6. **Output.** Write `<folder>/ux-review.md`, change no other tracked file, and commit only this file: `docs: UX review of mockups (#<issue>)`. Summarize in the chat in at most 5 lines.

### Personas

- **Cook at the stove:** phone or tablet on the counter, hands busy, reads from a distance.
- **Planner:** picks dishes for the week, often on a desktop, compares time, effort and the kids' rating.
- **Kids and family:** look at recipes or rate them.
- **Editor:** enters and edits recipes (#9).

### Finding format

Number the findings `U1`, `U2`, … in order of severity. Every finding has all these lines:

```markdown
#### U1 · MAJOR · <short title>
- Source: <persona and scenario, or the named rule, e.g. "WCAG 1.4.3 contrast">
- Evidence: `detail-390.png`, <page area>
- Problem: <what goes wrong, for whom>
- Suggestion: <one concrete change>
- Decision: pending
```

The human sets each `Decision:` to `adopt` or `skip`.

## Apply

1. Read `<folder>/ux-review.md`. If any finding has `Decision: pending`, list the open findings and stop. Change nothing.
2. Implement only the findings with `Decision: adopt`. Change only files in `<folder>`: the mockup files, and the README where a recorded decision changes. Leave `skip` findings untouched.
3. Render again and check each adopted finding in the screenshots.
4. Add `- Outcome: done – <one sentence>` to each adopted finding. If one could not be done, say so and do not write `done`.
5. Commit only files of `<folder>`: `docs: apply UX review to mockups (#<issue>)`.
