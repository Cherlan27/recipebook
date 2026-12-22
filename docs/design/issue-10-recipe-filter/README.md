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
| `states.html` | 1: no search, no filter · 2: search "soup" · 3: no recipe matches · 4: request in flight (list dimmed, count "Searching …") |

## Decisions from refinement

- **Filtering happens in the backend:** `GET /api/recipes` gets optional query
  parameters (search text, tags, and a lower and an upper bound for time,
  effort and kids' favorite). Rules from the critical check of this decision,
  so it keeps working as the book grows:
  - **Requests:** the search waits about 300 ms after the last keystroke; a
    slider sends when the thumb is released, not while it moves. A new
    request cancels the previous one, and only the answer to the latest
    request may update the list (no out-of-order answers).
  - **Answer shape:** the list answers `{"items": [...], "total": <all
    recipes>}` instead of a bare array, so "3 of 7 recipes" needs no second
    request and paging (`limit`/`offset`) can be added later without breaking
    the API. Paging itself is not built now. This changes the API contract:
    an ADR is needed before it is implemented, and every caller of the list
    (overview, #25 form) moves to the new shape.
  - **Tags with counts:** `GET /api/tags` answers every tag with the number
    of recipes that carry it. "Most used", the "Other tags" suggestions and
    the tag suggestions of the #25 form use it, never the filtered list.
  - **Search with umlauts:** SQLite's `LIKE` ignores case only for ASCII, so
    "käse" would miss "Käsespätzle". Recipes get a normalized search key of
    the name (NFC, trimmed, casefolded, as `tags.name_key`), filled by a
    migration for existing recipes; the search normalizes the input the same
    way and escapes `%` and `_`. Full-text search (SQLite FTS5) is left for
    later.
  - **Invalid parameters** (for example `time=60-15`, `effort=0-9`, text where
    a number belongs) answer `422`, like the write endpoints.
  - **No extra indexes:** below about 10,000 recipes a scan of the table is
    faster than maintaining indexes on time, effort and kids' favorite.
- **Search field always visible, filters in a panel:** the "Filters" button
  shows how many filters are active. Active filters appear as removable chips
  above the list, with "Clear all". The search field has a clear button.
- **Range sliders with two thumbs** (PrimeVue `Slider` with `range` and
  `step`) for time, effort and kids' favorite: the user narrows a range from
  both sides. The filled part between the thumbs is the range that stays in
  the list; the full range means no filter.
  - Time: 0, 15, 30, 45, 60, 90, 120, 120+ min ("120+" has no upper limit).
  - Effort: Easy, Medium, Elaborate.
  - Kids' favorite: 0 to 10.
  - The current range stands above the slider in words: "15–60 min", "Up to
    60 min", "From 30 min", "Easy – Medium", "Medium only", "5 or more",
    "Any time" / "Any effort" / "Any rating" for the full range.
  - Each thumb is its own slider for keyboard and screen readers ("Time,
    from" / "Time, to"); arrow keys move one stop; the thumbs cannot pass
    each other. Thumbs are 28 px with a 44 px hit area; the implementation
    keeps the 44 px hit area on the thumbs at phone width.
  - When both thumbs rest on the same stop, a drag toward lower values
    moves the "from" thumb and a drag toward higher values moves the "to"
    thumb; a frontend test covers this rule.
  - Active filter chips read "15–60 min", "Easy – Medium", "Kids 5–10".
  - The backend gets a lower and an upper bound per field; the full range
    sends neither.
- **Tags scale with a search field:** a chip cloud of all tags grows too long.
  - "Most used": the 6 tags with the most recipes as toggle buttons with
    their use count; one tap each.
  - "Other tags": a search field with suggestions (the same control as the
    tag input in #25, PrimeVue `AutoComplete` with `multiple`). It suggests
    only tags outside "Most used"; chosen ones appear as chips in the field.
    In the panel the suggestions push the content down instead of floating,
    so they never hide behind the panel's edge. A chosen rare tag stays a
    removable chip in the "Other tags" field and also appears as a removable
    chip in the overview chip row; it never joins "Most used".
  - Several tags can be chosen; a recipe must have **all** chosen tags.
- **Empty values:** as soon as a range is narrowed, recipes without a value
  for that field are left out (for example a recipe without time when the
  time range is "Up to 30 min"). The full range keeps them. The panel says so.
- **Search:** in the recipe name, case does not matter.
- **Result count:** "3 of 7 recipes" while a search or filter is active,
  "7 recipes" otherwise. It is a live region, so screen readers hear changes.
- **Panel behavior:** a change in the panel applies at once; the list behind
  it updates and the main button says "Show 3 recipes". The button, "×",
  Escape and a tap on the backdrop close the panel. The button only closes
  the panel; it never gates the results, the count in its label only reflects
  the current list.
- **State is kept in the address:** search and filters are part of the URL
  (for example `#/?q=soup&tags=main&time=15-60`). Going to a recipe and back, a
  reload, or a bookmark restores them.
  - A range is sent and stored as `field=lower-upper` with the stop values
    (minutes for time, the stored effort 1 = Easy / 2 = Medium / 3 = Elaborate,
    0–10 for kids' favorite), for example `time=15-60`, `effort=1-2`,
    `kids=5-10`. The upper bound stays empty when the range has no upper
    limit, that is the top stop "120+" for time (`time=90-`). The full
    range sends no range parameter at all.
- **No match:** "No recipes match" with "Clear search and filters".
- **Kept from #18 and #25:** cards, "New recipe", the empty-database and
  backend-unreachable hints.

## Open for the UX review

- Should a change in the panel apply at once (as drawn) or only on "Show …"?
- Are the slider stops right, and are two thumbs precise enough on the phone?
- Is "Most used" (6 tags) plus "Other tags" clear, or should chosen rare tags
  also appear among the quick picks?
