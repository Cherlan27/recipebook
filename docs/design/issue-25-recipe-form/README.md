# Mockups for issue #25: create, edit and delete recipes in the app

Static HTML, no build step. Open `overview.html` in a browser and follow the
links: "New recipe" → `new.html`, a card → `detail.html`, "Edit" → `edit.html`,
"Delete" → `delete.html`. Resize the window for the phone, tablet and desktop
layouts. The pages use the #18 styles (`../issue-18-recipe-styling/mockup.css`);
`form.css` adds only the new parts.

These files are a reference for the implementation, not app code.

## Pages

| Page | Shows |
|---|---|
| `overview.html` | "New recipe" button next to the title; toast after a delete |
| `detail.html` | "Edit" and "Delete" in the header area; toast after a save |
| `new.html` | Empty create form |
| `edit.html` | Filled edit form; the tag field is open with suggestions |
| `errors.html` | 1: name missing · 2: save failed (no server answer) · 3: saving (button disabled, “Saving …”) · 4: API 422 on a field other than the name |
| `delete.html` | Delete confirmation on the detail page |
| `discard.html` | Leaving the form with unsaved changes |

## Decisions from refinement

- **Own pages, no dialog:** routes `/recipes/new` and `/recipes/:id/edit`. Long
  ingredient and step lists need the room; the browser back button works.
- **Ingredients and steps:** one text area each, one entry per line, as stored
  by the API. A live count ("10 ingredients") shows how the lines are read.
  Steps are numbered for display, so the user types no numbers.
- **Effort:** a segmented control with four choices, "Not set", "Easy",
  "Medium", "Elaborate" (PrimeVue `SelectButton`). "Not set" makes the empty
  value explicit.
- **Kids' favorite:** a number field with − and + buttons, 0 to 10, may stay
  empty (PrimeVue `InputNumber` with `showButtons`). The empty input shows
  the placeholder "0–10". From an empty field, + gives 1 and − gives 0;
  a button is disabled at its bound (− at 0, + at 10).
- **Tags:** chips with a remove button; typing shows existing tags with their
  use count and "Add new tag …" (PrimeVue `AutoComplete` with `multiple`).
  Matching ignores case, as the API does. Enter or comma adds the
  highlighted suggestion; the "Add new tag …" row is highlighted when the
  typed text matches no existing tag exactly. The input carries
  `aria-activedescendant` so screen readers announce the highlighted row. The
  suggestion list is capped at 280 px height and scrolls; the chip remove
  button keeps a 44×44 px hit area.
- **No number in the form:** the user neither sees nor changes the recipe
  number while creating or editing; it stays visible as the badge in the
  overview and the detail page.
  - Create: the frontend sends the largest number + 1. If the API answers
    `409` (someone saved at the same moment), it computes the number again and
    retries once without telling the user.
  - Edit: the frontend sends the stored number unchanged (`PUT` replaces all
    fields).
  - So numbers follow the order of entry; a recipe cannot be renumbered in the
    app.
- **Required field:** only the name, marked `*`.
- **Errors:**
  - Missing required fields are checked in the browser before sending.
  - API `422` messages appear under the field they name (`loc[-1]`).
  - A summary at the top links to each invalid field and gets focus after
    "Save".
  - A `409` after the retry is shown like a failed save (summary at the top,
    input kept).
  - When the server does not answer, the form keeps all input.
- **Action bar:** "Cancel" and "Create recipe" / "Save changes". In the app it
  sticks to the bottom of the screen (`position: sticky`). The mockup keeps it
  static, because full-page screenshots would paint a sticky bar across the
  form.
- **Saving state:** after "Save" or "Create recipe", the submit button is
  disabled and shows a spinner and the label "Saving …" until the server
  answers. A second tap cannot send a second request, so a double tap cannot
  create a duplicate recipe (state 3 in `errors.html`).
- **After saving:** the detail page of the recipe opens, with the toast
  "Recipe saved." **After deleting:** the overview opens, with the toast
  "“Lentil soup” was deleted."
- **Delete:** a confirmation dialog. Its default focus is "Keep recipe"; the
  danger button is red-700 `#b91c1c` (6.5:1 with white). "Keep recipe" is
  first in the DOM, so tab order matches the visual order: on top on the
  phone, left of the danger button from 640 px. A static page cannot hold the
  default focus on it; the implementation focuses "Keep recipe" when the
  dialog opens.
- **Unsaved changes:** "Cancel", back, or the header link ask before throwing
  input away ("Keep editing" / "Discard changes").
- **Desktop:** the form mirrors the detail page. "Recipe" and "Details" span
  the full width; ingredients (360 px) and steps sit side by side below.
- **Inputs:** 16 px or larger (no zoom on iOS), at least 44 px high. Field
  borders use slate-400 `#94a3b8` (3:1 against white).
- **Empty overview (from #18 `states.html`):** gets the same "New recipe"
  button below "Add your first recipe to see it here." It is not drawn again
  here.

## Resolved from the UX review (`ux-review.md`)

- **Edit and delete stay as labeled full-row buttons** on phone and tablet.
  Icon buttons in the orange header would save the row but have no text and
  raise the mistap risk on "Delete", the most destructive action in the app.
- **No "Save and add another"** for batch entry for now.
