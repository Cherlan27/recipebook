# UX review of mockups for issue #5: login with own accounts

Reviewed 2026-12-23 against issue #5 (acceptance criteria: login page in the
existing PrimeVue style, username and logout in the header, redirect after 401,
input kept when the session expires in the recipe form). Screenshots rendered at
390, 768 and 1280 px with `npm --prefix frontend run screenshot -- docs/design/issue-5-login`.
The Inter web font loaded in all screenshots. Sticky/fixed parts cut off in the
full-page screenshots are a rendering artifact, not a finding.

Contrast was verified by calculation from the CSS tokens (WCAG 2.x relative
luminance): `#64748b` on white 4.76:1, white on `#c2410c` 5.18:1, `#9a3412` on
white 7.31:1, `#b91c1c` on white 6.47:1, `#991b1b` on `#fef2f2` 7.60:1,
`#0f172a` on `#eff6ff` 16.40:1. All pass WCAG AA. The disabled "Log in" button
in states 3 and 4 blends to 3.13:1, which is acceptable because inactive
components are exempt from 1.4.3. Target sizes: brand, logout, show-button and
`.btn` all have `min-height: 44px`; no size violations found in the new parts.

## Findings

#### U1 · MAJOR · No error state for the login dialog in the recipe form
- Source: Editor persona — session expires while editing, dialog opens, wrong password is typed (Nielsen 9: error prevention/recovery)
- Evidence: `session-expired-390.png`, `login-states.html` (states 1 and 5 cover the login page only)
- Problem: The dialog has no mocked state for a failed login inside it. The editor does not know how a wrong password looks there (inline alert? does "Log in and save" stay armed?), and the implementer has no reference for this acceptance-critical flow.
- Suggestion: Add a state to `session-expired.html` (or `login-states.html`) showing the dialog with the red `.alert` "Login failed" inside it and the username kept, password cleared.
- Decision: adopt
- Outcome: done – added `session-expired-error.html` with the alert inside the dialog.

#### U2 · MINOR · Lockout state has no countdown and the disabled button gives no feedback
- Source: Cook at the stove on the phone; Nielsen 1 (visibility of system status); WCAG 4.1.3 (status messages)
- Evidence: `login-states-390.png`, state 3 "Too many failed attempts"
- Problem: "Try again in 30 seconds" is static. A user with busy hands taps "Log in", nothing happens and nothing says why; screen-reader users get no update when the button becomes usable again.
- Suggestion: Mock a ticking countdown (or "You can try again at 14:32") in an `aria-live="polite"` element, and consider re-enabling the button so a tap returns the server message instead of doing nothing.
- Decision: adopt
- Outcome: done – adapted: visible countdown, screen readers hear only start and end; the button stays disabled until the time is over.

#### U3 · MINOR · "Not now" leaves the form in an unsavable state without saying what happens next
- Source: Editor persona — closes the dialog with "Not now", keeps editing, presses "Save changes"
- Evidence: `session-expired.html` (`Not now` is `href="#"`), README decision "Not now closes the dialog and returns to the form"
- Problem: After closing, the session is still expired but the page looks normal; pressing "Save changes" will fail again. The mockup and README do not say whether the dialog reopens on the next save or the input is otherwise protected.
- Suggestion: State in the README that the next save attempt reopens the dialog (or shows the failed-save alert), so the implementer builds a loop instead of a dead end.
- Decision: adopt
- Outcome: done – README: the input stays and the next save opens the dialog again.

#### U4 · MINOR · Dialog keyboard behavior is unspecified
- Source: Accessibility (WCAG 2.4.3 focus order, 2.1.2 no keyboard trap); named rule
- Evidence: `session-expired.html` (`.dialog` has `role="dialog" aria-modal="true"`, background uses `inert`)
- Problem: The background is correctly inert, but the mockup and README say nothing about where focus goes when the dialog opens, whether Tab cycles inside it, whether Esc closes it (same as "Not now"?), and where focus returns afterwards. This is the flow that protects unsaved recipe input.
- Suggestion: Note in the README: focus moves to the username field on open, Tab cycles inside the dialog, Esc behaves like "Not now", focus returns to "Save changes" after close.
- Decision: adopt
- Outcome: done – adapted: README describes focus, Tab and Esc; focus starts in the password field because the username is filled in.

#### U5 · MINOR · "Logging in" state is silent for assistive technology
- Source: Accessibility (WCAG 4.1.3 status messages); Nielsen 1
- Evidence: `login-states-390.png`, state 4 "Logging in …"
- Problem: The button changes to a spinner and the fields are disabled, but nothing is marked as a live status; a screen-reader user who taps "Log in" hears nothing happen.
- Suggestion: Mark the submit area with `aria-busy="true"` and put "Logging in …" in an `aria-live="polite"` region.
- Decision: adopt
- Outcome: done – state 4 has `aria-busy` and a status region.

#### U6 · MINOR · The login form on `login.html` uses a link instead of a submit button
- Source: Consistency and browser behavior; `login.html` vs `login-states.html`
- Evidence: `login.html` line with `<a class="btn" href="overview.html">Log in</a>`
- Problem: `login-states.html` correctly uses `<button type="submit">`, but the main page uses an anchor. With two fields and no submit button, pressing Enter does nothing in browsers, so a keyboard user types the password and the form silently refuses.
- Suggestion: Use `<button class="btn" type="submit">` in `login.html` as in the states page.
- Decision: skip

#### U7 · IDEA · "Show" button label should reflect the toggled state
- Source: Accessibility (WCAG 4.1.2 name, role, value)
- Evidence: `login-states-390.png`, password field, "Show" button with `aria-pressed`
- Problem: `aria-pressed` is set, but the visible label stays "Show password" after toggling; the sighted user sees "Show" while the password is visible.
- Suggestion: Note in the README that the button becomes "Hide" with label "Hide password" when active.
- Decision: adopt
- Outcome: done – adapted: state 5 shows "Hide"; `aria-pressed` is removed because the label carries the state.

#### U8 · IDEA · No Caps Lock hint on the password field
- Source: Cook at the stove on the phone/tablet keyboard; login usability
- Evidence: `login.html`, password field
- Problem: A silent Caps Lock leads to "wrong password" and, after repeats, to the lockout in state 3.
- Suggestion: Add an optional hint state ("Caps Lock is on") under the password field to `login-states.html`.
- Decision: skip

## Notes (no finding)

- Contrast and target sizes of all new parts pass (values above); no finding needed.
- Autocomplete attributes (`username`, `current-password`), `autocapitalize="none"`,
  `spellcheck="false"`, `autofocus` on username, `role="alert"` on errors,
  `role="status"` on the neutral notice, `visually-hidden` "Logged in as",
  `title` on the truncated account name, and `inert` on the background are all
  done right in the mockups.
- The README decisions (header new in the app, no account menu, one message for
  wrong credentials, login page without header) show no concrete drawback.