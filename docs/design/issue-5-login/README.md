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
| `login-states.html` | 1: wrong username or password · 2: empty fields · 3: too many failed attempts · 4: logging in · 5: server not reachable · 6: session expired |
| `overview.html` | Header with username and "Log out" |
| `detail.html` | The same header with a long username |
| `session-expired.html` | The session expired while a recipe form has unsaved input |

## Proposed decisions

- **The header is new in the app.** So far it exists only in the mockups of #18
  and #25. It shows the brand (link to the overview), the username and
  "Log out" on every page after login. The back link stays in the page, as in
  the app today.
- **No account menu:** there is only one action, so "Log out" is directly
  visible. A long username is cut off with "…".
- **The login page has no header** and shows no recipe data.
- **One message for wrong credentials:** it does not say whether the username
  exists.
- **Too many attempts:** the button is disabled until the time is over. The
  30 seconds are an example; the proposal sets the real value.
- **Forgotten password:** a hint points to the person who runs the app, because
  there is no reset by email.
- **Expired session without unsaved input:** login page with a neutral notice,
  then back to the page the user was on.
- **Expired session in the recipe form:** a login dialog opens above the form
  and the input stays. "Log in and save" repeats the save. "Not now" closes the
  dialog and returns to the form (no link in the mockup).
- **Password managers:** the fields use `autocomplete="username"` and
  `autocomplete="current-password"`. "Show" makes the password readable.
