# Mockups for issue #33: week calendar

Static HTML, no build step. Open `calendar.html` in a browser and follow the
links: "Add" → `add.html`, a recipe → `detail.html`, "Plan" → `plan.html`,
"Delete" → `delete.html`, the left arrow → `calendar-past.html`. "Recipes" in the
navigation opens the detail page, because the overview does not change.
In the examples, today is Wednesday, 23 December 2026.

These files are a reference for the implementation, not app code. The colors are
those of #32 (approved, not merged yet); `calendar.css` holds a copy of them.

## Pages

| Page | Shows |
|---|---|
| `calendar.html` | This week, several recipes on one day, long names, long username |
| `calendar-past.html` | A past week with a deleted recipe and a recipe without a time |
| `add.html` | Picker: add a recipe to a day |
| `detail.html` | Recipe page with "Last planned", "Next planned" and "Plan" |
| `plan.html` | Choose a date; the day already has another recipe |
| `plan-taken.html` | The recipe is already planned on the chosen date |
| `delete.html` | Delete dialog for a recipe that is still planned |
| `navigation.html` | Limit check: the header with two, three and four areas |
| `states.html` | 1: empty week · 2: loading · 3: load error · 4: removed, with undo · 5: adding failed · 6: search without a match · 7: no recipes yet |

## Decisions

- **Navigation:** "Recipes" and "Calendar" are in the header from 1024 px. On the
  phone and tablet they are a second row with equal columns. "Recipes" is also
  active on the recipe page and in the form.
- **Room for more areas:** the shopping list is planned as a third area, with the
  short label "Shopping". Measured in `navigation.html`: three areas fit from
  320 px. Inside the header, three areas do not fit at 640 px, which is why the
  second row goes up to 1024 px. Four areas squeeze the icons on the phone; then
  the icon has to go above the label. Only areas that are used on their own
  belong here; account actions and settings belong next to the username.
- **Rejected: bar at the bottom of the phone.** It is easier to reach with the
  thumb, but it collides with the save bar of the recipe form and with toasts,
  and it takes space from the recipe all the time. Rejected: menu button (☰),
  because it hides two or three areas behind an extra tap.
- **Links, not ARIA tabs:** the areas are pages with their own address, marked
  with `aria-current`.
- **Week layout:** seven columns from 1024 px. Below that, the days are listed
  one below the other, because names do not fit into narrow columns.
- **Today** has a thicker border and the word "Today", not only a color.
- **Opening the calendar:** if today is not fully on the first screen, the page
  scrolls to it. "Today" does the same, also in the current week. Coming back from
  a recipe restores the old scroll position instead.
- **Past days** look and work like other days: the history can be corrected.
- **Add:** a tap on a recipe adds it and closes the picker (product owner,
  2026-12-23). A second recipe needs a second "Add". Recipes that are
  already planned on that day are shown but cannot be chosen.
- **Remove:** no question first. A toast offers "Undo".
- **Deleted recipe:** dashed border, the word "Deleted", no link. It can still
  be removed from the day.
- **"Plan" on the recipe page** opens a month view. The text below it says what
  is already planned on the chosen day. Past dates can be chosen.
- **"Last planned"** is the latest date up to today, **"Next planned"** the first
  date after today. A line without a date is not shown.
- **Delete dialog:** names the dates from today on. Past dates are not mentioned.
- **Keyboard:** the picker starts in the search field, the date dialog on the
  chosen day. Tab stays inside, Esc closes, and focus returns to the button that
  opened the dialog.

## Open for the UX review

1. "Next planned" is not in the issue. Keep it on the recipe page?
2. On the phone, the recipe page has two rows that look like tabs: the areas and
   "Ingredients / Steps". Is the dark header enough to tell them apart?
