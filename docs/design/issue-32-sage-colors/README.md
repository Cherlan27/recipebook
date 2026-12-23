# Mockups for issue #32: sage green color scheme

Static HTML, no build step. Open `overview.html` in a browser and follow the
links. The pages are the approved mockups of #10, #25 and #5 with the account
header of #5 on every page. `sage.css` changes only colors; layout, font and
sizes stay as they are.

These files are a reference for the implementation, not app code.

**Status:** the product owner chose variant A (dark sage header, light sage
background) on 2026-12-23. The UX review findings U1 to U4 are applied on
2026-12-23.

## Pages

| Page | Shows |
|---|---|
| `overview.html` | Overview with search, active filters and cards |
| `palette.html` | Color scale 50–950, contrast of the text pairs, buttons, browser tab icon |
| `detail.html` | Recipe detail with a toast |
| `filters.html` | Filter panel with sliders and selected tags |
| `edit.html` | Recipe form with tag suggestions and focus outline |
| `errors.html` | Form errors and saving state |
| `delete.html` | Delete dialog |
| `login.html`, `login-states.html` | Login page and its states |

## Colors

- **Dark sage header, light sage background:** rejected were the cream
  background of today with sage accents, and a light sage header with dark text.
- **Dark sage for actions:** classic sage (`#9caf88`) gives white text only
  2.4:1. Buttons, links and sliders use `#4f6b4a` (5.9:1), hover `#3d5439`.
- **Light sage for areas:** badges, tags and borders use the steps 50 to 300.
- **Red stays** for errors and delete, always with text or an icon, so the
  meaning does not depend on telling red from green.
- **Hard-coded orange:** `#fdba74` on `.card:hover` becomes the token
  `--primary-border-hover`.
- **Field border:** `#94a3b8` has only 2.6:1 on white, not the 3:1 its comment
  claims. The mockup uses `#7d8b78` (3.6:1).
- **Tint:** `#f8faf7` instead of the first draft `#f4f7f2`, because muted text
  on it had only 4.4:1.
- **U1 – highlighted suggestion:** the row with `aria-selected="true"` uses
  `--primary-soft` as background, and its count text uses `--muted-dark`
  (6.3:1).
- **U2 – button hover:** `.btn-secondary:hover` and `.btn-text:hover` use
  `--primary-soft` as the hover background (text on it 7.0:1).
- **U3 – disabled stepper:** the disabled button gets the light border
  `--line` instead of `--field-border`.
- **U4 – browser tab icon:** the purple Vite icon is replaced by
  `favicon.svg` from this folder. The implementation replaces
  `frontend/public/favicon.svg` with it.
