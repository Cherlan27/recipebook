# Review: sage-colors

## Round 1

Base `origin/main` @ 029e423 · Head 10009ad · 2026-12-23 · Reviewer: pi/qwen4

### Summary
The palette migration is solid: all tokens and preset steps match `sage.css` exactly, the Aura override fix (design D2) is real (Aura's light `primary.color` is `{primary.500}`, verified in `node_modules/@primeuix/themes/aura`), and all 75 browser checks pass. Three small findings: the new error scenario claims an icon the app does not have and the check does not test, one unrelated rename slipped into the colors-only diff, and `trail check` fails on a keyword conflict in the ADR-11 sentence.

### Verification
| step | result |
|---|---|
| `make -j4 check` | ✅ exit 0 (175 backend tests, frontend tests, build, openspec validate) |
| `make check-ui` | ✅ ALL PASSED (75 checks), incl. all 10 `colors:` checks |
| `grep -rniE "orange\|c2410c\|..." frontend/src` (task 4.1) | ✅ nothing found |
| `trail check` | ❌ exit 1, one conflict (R3) |
| screenshots `frontend/.ux-review/ui-checks/` | ✅ overview, form, detail, filters, dialog all sage, no orange left |

### Findings

#### R1 · MAJOR · `frontend/src/components/FieldError.vue:11`
The scenario "Errors do not depend on color alone" (delta spec `recipe-ui`) requires "a message with an icon and a text". The app has no icon: `FieldError.vue` renders only `<span>{{ message }}</span>`, and the mockups (`docs/design/issue-32-sage-colors/errors.html:41`, also `issue-25-recipe-form/errors.html:39`) show an SVG icon in every `.field-error` (the app's `.field-error` CSS keeps `gap: 6px` for it). The check `colors: errors do not depend on color alone` (`frontend/ui-checks/colors.check.mjs`) proves only the red border and the text, so the scenario is not fully implemented and the claimed "Verified by a browser check" does not cover the icon. The error summary alert (`.alert` in `RecipeFormView.vue:390`) misses its mockup icon too, but that is outside the scenario. The requirement text itself says "a text **or** an icon", so the spec is internally inconsistent.
- Recommendation: decide — the requirement is met by text alone; only the scenario and the mockup ask for the icon
  - Option A: add the mockup's SVG icon to `FieldError.vue` and assert it in the check — matches the mockup and the scenario text as written
  - Option B: correct the scenario to "a message with a text" — matches the requirement text and the issue's acceptance criterion ("durch Text oder Symbol")
- Decision: fix — option A: add the icon of the mockup to `FieldError.vue` and assert it in the check
- Status: fixed

#### R2 · MINOR · `frontend/src/components/FilterPanel.vue:172`
Commit 541ce60 renames `timeStopsToRange` to `stopsToTimeRange` (three lines). No task, spec or design asks for it; the change is scoped "Colors only". Pure rename, no behaviour change (all tests pass). Failure scenario: the colors-only commit now carries an unrelated edit, so blame and review of this PR must judge an extra change nobody planned.
- Recommendation: decide —
  - Option A: revert the rename — keeps the diff exactly on scope
  - Option B: keep it — the name matches its sibling `stopsToPlainRange`
- Decision: fix — option A: revert the rename; task 4.1 now searches for the whole word "orange"
- Status: fixed

#### R3 · MINOR · `docs/adr/0011-primevue-ui-library.md:9`
`trail check` exits 1: the sentence added by task 1.1 ("…PrimeVue 4 and the Aura preset stay.") is flagged as a conflict with the learning "Stay on PrimeVue 4" (`l-6229a465`). The sentence actually upholds that decision (it keeps PrimeVue 4); the match is a keyword false positive on "primevue". `trail check` is not part of `make check` or CI, but a contributor running it sees a failing check. Trail itself allows the reason in the commit message or PR description.
- Recommendation: skip — state in the PR description that the ADR-11 line keeps PrimeVue 4 and that the trail conflict is a keyword false positive
- Decision: skip — explained in the PR description
- Status: open

#### R4 · MAJOR · `frontend/src/App.vue:8`
PrimeVue components still take some colors from Aura where the mockups define their own: the Toast renders Aura severity colors (success `green.*`, error `red.*`, see `@primeuix/themes` message/colorScheme) while the mockup toast (`issue-25-recipe-form/form.css:114`) is dark `--heading` with a green check; the ConfirmDialog neutrals are Aura surface tokens. All primary-derived colors are sage now (screenshots, `--p-*` check). This is pre-existing from #25, unchanged by this diff, and covered by the manual acceptance scenario ("the toasts match the mockups"); #32 changes no toast code.
- Recommendation: skip — out of scope for a colors-token change; if the product owner notices it at manual acceptance, file a follow-up issue
- Decision: fix — raised to MAJOR by the coordinator: the success toast has 3.15:1, below the 4.5:1 of the new requirement. Take the toast colors from the mockup; position, size and texts stay
- Status: fixed

### Nits
- N1 · `frontend/src/theme.ts:57`, `frontend/src/theme.test.ts:58` — both files lost their trailing newline.
- N2 · `.trail/learnings/2026-12-23-sage-green-app-colors-dark-sage-lukas.md` — superseded by `…-lukas-2.md` (`replaces: l-155999ec`) but still `status: active` with the stale line "the product owner has not decided on that yet".

Nits: N1 `Decision: fix`. N2 `Decision: skip`: a replaced learning stays as the record.
