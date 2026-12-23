# Mockup for issue #38: Christmas greeting

Static HTML, no build step. Open `greeting.html` in a browser. "Continue" leads to
the overview mockup of #32 as an example of the page behind the greeting.

This file is a reference for the implementation, not app code.

## Decisions

- **When:** on December 24, 25 and 26 at every opening of the app (product owner,
  2026-12-23). Changing pages inside the app does not show it again.
- **Decided once per page load:** when the first page after the start or after the login
  opens. It never appears later in the same page load: not past midnight, not when the
  server becomes reachable again, not after a second login.
- **Full screen, dark sage:** the app header color of #32 as the background. White
  text on it has 8.3:1. Red on this green has only 1.6:1, so the hat has a white outline.
- **Text in English** like the rest of the app: "Hoho, Merry Christmas", "Continue".
- **Main action:** a tap or click anywhere closes the greeting, for wet or busy hands in
  the kitchen. "Continue" is the visible way: it has the focus from the start; Esc does the same. In the
  app it is a real button, in the mockup it is a link.
- **"Don't show again today"** (product owner, 2026-12-23): small text in the bottom right
  corner, away from "Continue". It closes the
  greeting and keeps it away on this device until the next day. All other ways to close it
  bring it back at the next opening.
- **The Santa is decorative** for screen readers. The heading names the dialog.
- **The Santa laughs** (product owner, 2026-12-23): his head shakes and his mouth opens in
  two bursts, 4 seconds in total, then he keeps smiling. With "reduce motion" in the
  system settings he stands still. "Continue" works from the start.
- **No snow or sound.**
- **Low windows** (phone in landscape): the Santa gets smaller, the content scrolls if needed.
