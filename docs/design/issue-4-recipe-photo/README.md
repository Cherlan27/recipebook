# Mockups for issue #4: recipe photo

Static HTML, no build step. Open `overview.html` in a browser and follow the links.
These files are a reference for the implementation, not app code. The photos are
drawings (SVG) that stand in for real photos. The form is simplified: only the
"Photo" section is new, all other fields stay as they are in the app.

## Pages

| Page | Shows |
|---|---|
| `overview.html` | Cards with a wide photo on top, with and without a photo |
| `overview-no-photos.html` | No listed recipe has a photo: cards as today |
| `detail.html` | Recipe with a landscape photo |
| `detail-portrait.html` | Recipe with a portrait photo |
| `detail-no-photo.html` | Recipe without a photo, as today |
| `new.html` | New recipe, no photo yet |
| `edit.html` | Edit a recipe that has a photo |
| `states.html` | 1: new photo chosen · 2: removed · 3: too large · 4: wrong type · 5: damaged · 6: uploading · 7: photo failed · 8: photo not loaded |

## Decisions

- **One photo per recipe** (product owner, 2026-12-23). Scans of paper recipes, several
  photos and cropping are not part of this issue. Photos in the calendar and in the
  recipe picker are a follow-up issue.
- **The photo belongs to the form** (product owner, 2026-12-23). It is uploaded,
  replaced or removed only when the recipe is saved. "Cancel" discards it too.
- **Only smaller versions are stored** (product owner, 2026-12-23), without metadata
  such as the location. The original is not kept.
- **Frame:** photos fill their frame and are cut at the edges. The middle stays visible.
- **Overview:** a wide photo on top of the card (product owner, 2026-12-23).
  Rejected: a small square photo beside the name. It needs less scrolling on the
  phone, but the photo is too much in the background.
- **No photo:** on the phone the card has no photo area, so the list stays short.
  From 640 px it shows a quiet placeholder, so the cards of a row stay aligned. If
  none of the listed recipes has a photo, no card has a photo area (U4). The recipe page shows nothing, so the ingredients start earlier.
- **If only the photo fails,** the recipe stays saved. "Try again" saves
  changed fields first, then sends the photo, and never creates a second recipe (U2).
  "Leave without photo" asks the usual discard question if fields were changed. If the
  server refuses the file, there is no "Try again", because it would fail again (U1).
- **Undo** in the form returns to the state before: the old photo, or no photo (U5).
- **Frame on the recipe page:** fixed heights, 140 px on the phone, 210 px on the
  tablet, 240 px on the desktop, for landscape and portrait photos (U3, U7).
- **Errors in the form** are announced and connected to the choose button, which
  keeps the focus (U6).
- **Alternative text:** empty in the list, because the name is next to the photo.
  On the recipe page it is "Photo of" and the recipe name.
