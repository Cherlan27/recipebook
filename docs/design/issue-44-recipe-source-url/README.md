# Mockups for issue #44: recipe source

Static HTML, no build step. Open `detail.html` in a browser. These files are a
reference for the implementation, not app code. The form is simplified: only the
"Source" field is new, all other fields stay as they are in the app.

## Pages

| Page | Shows |
|---|---|
| `detail.html` | Recipe with a source beside the tags |
| `new.html` | New recipe, empty source field |
| `edit.html` | Edit a recipe that has a source |
| `states.html` | 1: not a web address · 2: very long domain · 3: many tags · 4: no tags · 5: no source |

## Decisions

- **The link shows only the domain** without `www.` (product owner, 2026-12-28). It opens
  the full address in a new tab. A very long domain is cut with "…".
- **The source stands beside the tags** (product owner, 2026-12-28) and wraps below them
  when the row is full. Rejected: a line below ingredients and steps. It is out of sight
  in long recipes.
- **An address without `https://` is completed** (product owner, 2026-12-28):
  `www.example.com/soup` is saved as `https://www.example.com/soup`. Text that is not a
  web address, and other schemes such as `javascript:`, are rejected with an error.
- **Form:** the field "Source" is in the section "Recipe", below the tags.
- **No source:** the recipe page looks as it does today.
