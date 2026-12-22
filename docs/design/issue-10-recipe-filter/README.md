# Mockups for issue #10: search and filter recipes

Static HTML, no build step. Open `overview.html` in a browser; "Filters" opens
`filters.html`. Resize the window for the phone, tablet and desktop layouts.
The pages use the #18 styles (`../issue-18-recipe-styling/mockup.css`) and the
#25 buttons, chips and toasts (`../issue-25-recipe-form/form.css`);
`filter.css` adds only the new parts.

These files are a reference for the implementation, not app code.

## Pages

| Page | Shows |
|---|---|
| `overview.html` | Search field, "Filters" button with the number of active filters, active filters as removable chips, "3 of 7 recipes" |
| `filters.html` | The filter panel: bottom sheet on the phone, right side panel from 640 px |
| `states.html` | 1: no search, no filter · 2: search "soup" · 3: no recipe matches |

## Decisions from refinement

- **Filtering happens in the backend:** `GET /api/recipes` gets optional query
  parameters (search text, tags, maximum time, maximum effort, minimum kids'
  favorite). The overview sends a new request when a filter changes, and
  waits about 300 ms after the last keystroke in the search field.
- **Search field always visible, filters in a panel:** the "Filters" button
  shows how many filters are active. Active filters appear as removable chips
  above the list, with "Clear all". The search field has a clear button.
- **Fixed steps instead of free values:**
  - Time: Any, Up to 15 min, Up to 30 min, Up to 60 min.
  - Effort: Any, Easy, Easy or medium.
  - Kids' favorite: Any, 5 or more, 8 or more.
  - Each group is a single choice; "Any" means no filter.
- **Tags:** all existing tags with their use count, several can be chosen. A
  recipe must have **all** chosen tags.
- **Empty values:** a recipe without a value for a chosen filter is left out
  (for example a recipe without time when "Up to 30 min" is chosen). The panel
  says so.
- **Search:** in the recipe name, case does not matter.
- **Result count:** "3 of 7 recipes" while a search or filter is active,
  "7 recipes" otherwise. It is a live region, so screen readers hear changes.
- **Panel behavior:** a change in the panel applies at once; the list behind
  it updates and the main button says "Show 3 recipes". The button, "×",
  Escape and a tap on the backdrop close the panel.
- **State is kept in the address:** search and filters are part of the URL
  (for example `#/?q=soup&tags=main&time=60`). Going to a recipe and back, a
  reload, or a bookmark restores them.
- **No match:** "No recipes match" with "Clear search and filters".
- **Kept from #18 and #25:** cards, "New recipe", the empty-database and
  backend-unreachable hints.

## Open for the UX review

- Should a change in the panel apply at once (as drawn) or only on "Show …"?
- Are the fixed steps for time, effort and kids' favorite the right ones?
