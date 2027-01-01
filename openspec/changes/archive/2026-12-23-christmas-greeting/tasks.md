## 1. Tests independent of the date

- [x] 1.1 Vitest setup: `Date` starts on 23 December 2026, 12:00 local time, and keeps ticking (design D4). A test proves both. All existing tests stay green without changes to them.
- [x] 1.2 `scripts/checkUi.mjs`: the same start date in every browser context, with an option for a check to set another date. The existing checks stay green; `calendar.check.mjs` keeps its own clock.

## 2. Date rule

- [x] 2.1 Pure function for the local date, with tests for the scenarios "Days with a greeting" and "Days without a greeting", for two different years.

## 3. Greeting

- [x] 3.1 Component `ChristmasGreeting.vue` with the native dialog (design D3), the SVG, texts and the substitute for `showModal()` in the test setup: scenarios "Greeting is open" and "Closing" as far as jsdom can show them.
- [x] 3.2 `App.vue` decides once (design D2): scenarios "Loaded again", "Login after the start", "Page change after closing", "Christmas starts while the app is open", "Backend unreachable at the start".
- [x] 3.3 "Don't show again today" (design D5): scenarios "Turned off for today", "Next day" and "Storage is not available".
- [x] 3.4 Styles from `greeting.css` in `style.css` with the existing tokens: full screen, scroll lock of the page behind, the laugh and "reduce motion".

## 4. Browser checks

- [x] 4.1 `frontend/ui-checks/greeting.check.mjs` with the date set to 24 December 2026: scenarios "Login after the start", "Greeting is open" (focus also after the page behind has loaded, Tab, no scrolling behind), "Closing" (button, Escape, click, touch), "Layout" (all four sizes), "Laughing" and "Reduced motion"; contrast of heading and button at least 4.5:1.
- [x] 4.2 In the same file: no greeting on 23 December, and the greeting comes back after a reload on 24 December, but not after "Don't show again today".

## 5. Documentation

- [x] 5.1 arc42 chapter 05: rows for the component and the date rule. `CONTRIBUTING.md` or the comments of the test setup name the fixed start date.

## 6. Verification

- [x] 6.1 Run `make check`; it passes twice in a row.
- [x] 6.2 Run `make check-ui`; it passes.
- [x] 6.3 Compare the screenshots of the greeting with the mockup at 390 and 1280 px.
