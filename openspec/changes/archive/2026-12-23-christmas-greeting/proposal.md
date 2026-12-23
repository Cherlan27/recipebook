## Why

At Christmas the app should greet its users with a laughing Santa. A login lasts 30 days, so a greeting only on the login page would stay unseen by most people. Closes #38.

## What Changes

- On December 24, 25 and 26 a full-screen greeting covers the first page after every load of the app, for logged-in people only.
- It shows a laughing Santa (SVG in the project), "Hoho, Merry Christmas" and "Continue". "Continue", Escape and a tap anywhere close it.
- "Don't show again today" closes it and keeps it away on this device until the next day.
- Unit tests and browser checks get a fixed start date, so the greeting does not cover the app in tests that run on these days.

Not included: snow, sound, a setting to turn it off, other holidays.

## Capabilities

### New Capabilities

- `christmas-greeting`: when the greeting appears, what it shows and how it closes

### Modified Capabilities

None. The login still opens the wanted page; the greeting only lies above it.

## Impact

- Frontend: new component and date rule, `App.vue`, `style.css`, the test setup and `scripts/checkUi.mjs`.
- No change to backend, database, dependencies or deployment.
- Reference: mockup and decisions in `docs/design/issue-38-christmas-greeting/`.
