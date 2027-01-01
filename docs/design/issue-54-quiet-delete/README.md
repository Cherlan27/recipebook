# Mockups for issue #54: delete less prominent

Static HTML, no build step. Open `detail.html` in a browser. These files are a reference
for the implementation, not app code. `mockup.js` only makes the menu, the tabs and the
dialog work in the mockups. Only the menu is new; everything else stays as it is in the app.

## Pages

| Page | Shows |
|---|---|
| `detail.html` | Recipe page with "Edit" and the menu button "⋯" |
| `detail-menu.html` | The menu is open |
| `delete.html` | The confirm dialog, unchanged |

## Decisions (product owner, 2027-01-01)

- **"Delete recipe" is in a menu "⋯" beside "Edit".** It is always at the top of the page
  and needs two taps before the confirm dialog opens.
- Rejected: a quiet link at the end of the recipe page (a mockup was built and compared).
- Rejected: delete only in the edit form (a mockup was built and compared). It does not
  meet the acceptance criterion "Löschen bleibt ohne Umweg über andere Seiten auffindbar".

## Behavior

- The accessible name of "⋯" is "More actions". Escape, Tab, a second tap on "⋯" or a tap
  outside closes the menu. After Escape the focus is on "⋯"; Tab moves on from "⋯".
- While the menu is open, "⋯" has the background `--primary-soft`, as on hover.
- After "Keep recipe", Escape in the dialog and a failed delete the focus is on "⋯", because
  the menu entry is gone by then. This holds no matter if the menu was used by tap, mouse
  or keyboard. Each case gets a browser check.
- The confirm dialog keeps its texts, and "Keep recipe" has the focus.
- "Edit" keeps its natural width on the phone. All targets are at least 44 px high.
