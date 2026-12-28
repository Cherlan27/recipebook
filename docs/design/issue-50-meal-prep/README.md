# Mockups for issue #50: meal prep

Static HTML, no build step. Open `overview.html` in a browser. These files are a
reference for the implementation, not app code. Only the parts for "Meal prep" are
new; everything else stays as it is in the app, also where a mockup page is simpler.

## Pages

| Page | Shows |
|---|---|
| `new.html` | New recipe, switch off |
| `edit.html` | Edit a recipe that is good for meal prep, switch on |
| `detail.html` | Recipe page with the "Meal prep" mark |
| `filters.html` | Filter panel with the switch on |
| `overview.html` | Overview filtered by "main" and "Meal prep" |
| `states.html` | 1: not for meal prep · 2: many tags · 3: no tags and no source · 4: the switch · 5: filter without a match |

## Decisions (product owner, 2026-12-28)

- **Form:** a switch "Meal prep" at the end of the section "Details", below "Effort".
  It is off for a new recipe. The switch stands left of its name.
- **Recipe page:** a mark with an icon, first in the tag row. The icon and the filled
  background set it apart from the tags. If the switch is off, the page looks as it
  does today.
- **Filter:** the same switch between "Tags" and "Time", here at the right edge, where the
  other groups show their value. It is visible without
  scrolling on phones from 360×640 px, also with long tag names. Off means "all recipes", not "only recipes without meal prep".
- **Name and hint** are one label: a tap on either toggles the switch. The accessible name
  is only "Meal prep", the hint is the description.
- **Active filter:** a chip "Meal prep" that can be removed. It counts as one filter,
  and "Clear all" resets it.
- **No mark on the cards of the overview.** Rejected: the same mark on the cards (a mockup
  was built and compared). About 4 of 10 recipes would have it, and the filter already
  finds them. It can be added later without a change to the data.
