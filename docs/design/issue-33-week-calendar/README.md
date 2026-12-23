# Mockups for issue #33: week calendar

Static HTML, no build step. Open `calendar.html` in a browser and follow the
links: "Add" → `add.html`, a recipe → `detail-from-calendar.html`, "Plan" → `plan.html`,
"Delete" → `delete.html`, the left arrow → `calendar-past.html`. "Recipes" in the
navigation opens the detail page, because the overview does not change.
In the examples, today is Wednesday, 23 December 2026.

These files are a reference for the implementation, not app code. The colors
come from `sage.css` of #32.

## Pages

| Page | Shows |
|---|---|
| `calendar.html` | This week, several recipes on one day, long names, long username |
| `calendar-past.html` | A past week with a deleted recipe and a recipe without a time |
| `add.html` | Picker: add a recipe to a day |
| `detail.html` | Recipe page with "Last planned", "Next planned" and "Plan" |
| `detail-from-calendar.html` | The same page, opened from the calendar |
| `plan.html` | Choose a date; the day already has another recipe |
| `plan-taken.html` | The recipe is already planned on the chosen date |
| `delete.html` | Delete dialog for a recipe that is still planned |
| `navigation.html` | Limit check: the header with two, three and four areas |
| `states.html` | 1: empty week · 2: loading · 3: load error · 4: removed, with undo · 5: adding failed · 6: search without a match · 7: no recipes yet · 8: removing failed · 9: undo failed · 10: planned · 11: planning failed · 12: picker loading · 13: picker load error |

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
- **Picker:** shows time, effort and the kids' rating; on the phone below the name.
- **Remove:** no question first. A toast offers "Undo". Toasts with an action stay
  for at least 10 seconds, and the time stops while the toast has the pointer or
  the focus. Other toasts keep their duration (3 s, errors 5 s).
- **Failed changes:** the calendar shows the state of the server again, and a toast
  offers "Try again". The date dialog stays open and keeps the chosen day.
- **While the week is loading**, "Add" is disabled, because the picker cannot know
  what is already planned.
- **Shared plan:** the week is loaded again when the page becomes visible. If
  another person already added the same recipe to that day, adding is a success.
- **Back to the week:** a recipe opened from the calendar has the link "Calendar"
  instead of "All recipes". It returns to the same week and scroll position.
  "Recipes" stays the active area.
- **Deleted recipe:** dashed border, the words "Recipe deleted", no link. It can still
  be removed from the day, after a question: "Undo" cannot bring it back, because the
  recipe no longer exists.
- **"Plan" on the recipe page** opens a month view. The text below it says what
  is already planned on the chosen day. Past dates can be chosen. A dot marks days
  that already have this recipe. It opens on the first day from today on without
  this recipe. After planning, a toast names the day. In the calendar the new entry is
  enough; only screen readers get the message.
- **"Last planned"** is the latest date up to today, **"Next planned"** the first
  date after today, so that nobody plans a recipe twice. A value without a date is
  not shown. The year is shown only if it is not the current one. On the phone both
  are in one line with a quiet "Plan" button, so the ingredients start earlier.
- **Delete dialog:** names the first two dates from today on, then "and 3 more
  days". Past dates are not mentioned.
- **Keyboard:** the picker starts in the search field, the date dialog on the
  chosen day. Tab stays inside, Esc closes, and focus returns to the button that
  opened the dialog. After removing a recipe, the focus moves to "Add" of that day.
  "Remove" buttons name the recipe and the day.
- **Two rows that look like tabs** on the recipe page (phone) are accepted. The dark
  header sets the areas apart from "Ingredients / Steps", so it has to stay dark.
