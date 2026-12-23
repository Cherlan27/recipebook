# Mockup for issue #38: Christmas greeting

Static HTML, no build step. Open `greeting.html` in a browser. "Continue" leads to
the overview mockup of #32 as an example of the page behind the greeting.

This file is a reference for the implementation, not app code.

## Decisions

- **When:** on December 24, 25 and 26 at every opening of the app (product owner,
  2026-12-23). Changing pages inside the app does not show it again.
- **Full screen, dark sage:** the app header color of #32 as the background. The red
  hat and the white beard stand out on it, and white text has 8.3:1.
- **Text in English** like the rest of the app: "Hoho, Merry Christmas", "Continue".
- **One action:** "Continue" has the focus from the start; Esc does the same. In the
  app it is a real button, in the mockup it is a link.
- **The Santa is decorative** for screen readers. The heading names the dialog.
- **The Santa laughs** (product owner, 2026-12-23): his head shakes and his mouth opens in
  two bursts, 4 seconds in total, then he keeps smiling. With "reduce motion" in the
  system settings he stands still. "Continue" works from the start.
- **No snow or sound.**
- **Low windows** (phone in landscape): the Santa gets smaller, the content scrolls if needed.
