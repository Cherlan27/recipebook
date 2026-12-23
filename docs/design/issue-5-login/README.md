# Mockups for issue #5: login with own accounts

Static HTML, no build step. Open `login.html` in a browser and follow the
links: "Log in" → `overview.html`, a card → `detail.html`, "New recipe" or
"Edit" → `session-expired.html`, "Log out" → `login.html`. Resize the window
for the phone, tablet and desktop layouts. The pages use the styles of #18 and
#25; `login.css` adds only the new parts.

These files are a reference for the implementation, not app code.

## Pages

| Page | Shows |
|---|---|
| `login.html` | Empty login page |
| `login-states.html` | 1: wrong username or password · 2: empty fields · 3: too many failed attempts · 4: logging in · 5: server not reachable, password shown · 6: session expired |
| `overview.html` | Header with username and "Log out" |
| `detail.html` | The same header with a long username |
| `session-expired.html` | The session expired while a recipe form has unsaved input |
| `session-expired-error.html` | The same dialog after a wrong password |

## Decisions from refinement

- **The header is new in the app.** So far it exists only in the mockups of #18
  and #25. It shows the brand (link to the overview), the username and
  "Log out" on every page after login. The back link stays in the page, as in
  the app today.
- **No account menu:** there is only one action, so "Log out" is directly
  visible. A long username is cut off with "…".
- **The login page has no header** and shows no recipe data.
- **One message for wrong credentials:** it does not say whether the username
  exists.
- **Too many attempts:** the button is disabled until the time is over, and the
  visible text counts down. Screen readers hear only the start ("Try again in
  30 seconds.") and the end ("You can try again now."), not every second. The
  30 seconds are an example; the proposal sets the real value.
- **Forgotten password:** a hint points to the person who runs the app, because
  there is no reset by email.
- **Expired session without unsaved input:** login page with a neutral notice,
  then back to the page the user was on.
- **Expired session in the recipe form:** a login dialog opens above the form
  and the input stays. "Log in and save" repeats the save. "Not now" closes the
  dialog and returns to the form (no link in the mockup); the input stays, and
  the next save opens the dialog again.
- **Errors in the dialog:** the same messages as on the login page, inside the
  dialog. After a wrong password the username stays and the password is empty.
- **Keyboard in the dialog:** focus starts in the password field, because the
  username is filled in (in the username field if it is empty). Tab stays inside
  the dialog, Esc works like "Not now", and focus then returns to the save button.
- **Buttons in the dialog:** "Log in and save" is on top on the phone and on the
  right from 640 px. It comes first in the tab order.
- **Logging in:** the form is `aria-busy`, and a status region announces
  "Logging in …".
- **Password managers:** the fields use `autocomplete="username"` and
  `autocomplete="current-password"`. "Show" makes the password readable;
  the button is then called "Hide" ("Hide password" for screen readers), without
  `aria-pressed`.
