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
| `filters-tags.html` | The panel while finding a tag that is not among the most used |
| `states.html` | 1: no search, no filter · 2: search "soup" · 3: no recipe matches |

## Decisions from refinement

- **Filtering happens in the backend:** `GET /api/recipes` gets optional query
  parameters (search text, tags, maximum time, maximum effort, minimum kids'
  favorite). The overview sends a new request when a filter changes, and
  waits about 300 ms after the last keystroke in the search field.
- **Search field always visible, filters in a panel:** the "Filters" button
  shows how many filters are active. Active filters appear as removable chips
  above the list, with "Clear all". The search field has a clear button.
- **Sliders with snapping stops** (PrimeVue `Slider` with `step`) for time,
  effort and kids' favorite. One rule for all three: one end means "Any" (no
  filter), and moving away from it filters more strictly. The filled part of
  the track is the range that stays in the list.
  - Time, at most: 15, 30, 45, 60, 90, 120 min, then "Any" at the right end.
  - Effort, at most: Easy, Medium, then "Any" at the right end.
  - Kids' favorite, at least: "Any" at the left end, then 1 to 10.
  - The current value stands above the slider in words ("Up to 60 min",
    "Easy or medium", "8 or more") and is the slider's `aria-valuetext`.
  - The thumb is 28 px with a 44 px hit area; arrow keys move one stop.
  - Active filter chips read "≤ 60 min", "Easy or medium", "Kids 8+".
- **Tags scale with a search field:** a chip cloud of all tags grows too long.
  - "Most used": the 6 tags with the most recipes as toggle buttons with
    their use count; one tap each.
  - "Other tags": a search field with suggestions (the same control as the
    tag input in #25, PrimeVue `AutoComplete` with `multiple`). It suggests
    only tags outside "Most used"; chosen ones appear as chips in the field.
    In the panel the suggestions push the content down instead of floating,
    so they never hide behind the panel's edge.
  - Several tags can be chosen; a recipe must have **all** chosen tags.
- **Empty values:** a recipe without a value for a chosen filter is left out
  (for example a recipe without time when "Up to 30 min" is set). The panel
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
- Are the slider stops right, and are sliders precise enough on the phone?
- Is "Most used" (6 tags) plus "Other tags" clear, or should chosen rare tags
  also appear among the quick picks?
