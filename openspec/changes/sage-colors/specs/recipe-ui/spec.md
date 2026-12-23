## ADDED Requirements

### Requirement: The interface uses the sage color palette
All pages, the header, the panel, the dialogs and the PrimeVue components SHALL use the colors of `docs/design/issue-32-sage-colors/sage.css`; no color of the former orange palette SHALL remain. The primary color SHALL be `#4f6b4a` with `#3d5439` for hover, in the app's own styles and in the PrimeVue components alike. Text contrast SHALL be at least 4.5:1; focus outlines and field borders SHALL have at least 3:1 against their background. Errors and delete actions SHALL stay red and SHALL also carry a text or an icon.

#### Scenario: Preset and style tokens agree
- **GIVEN** the PrimeVue preset and the tokens in `style.css`
- **WHEN** the primary, hover, soft, tint and border colors are compared
- **THEN** each pair has the same value, and the preset has all steps from 50 to 950 of the sage scale
- Verified by Vitest.

#### Scenario: PrimeVue renders the sage primary color
- **WHEN** the overview is open in a browser
- **THEN** the computed `--p-primary-color` is `#4f6b4a`, `--p-primary-hover-color` is `#3d5439` and `--p-focus-ring-color` is `#4f6b4a`
- Verified by a browser check.

#### Scenario: No orange is left
- **WHEN** the overview, the filter panel, a detail view, the recipe form, the delete dialog and the login page are open, and a recipe card is hovered
- **THEN** no element has a text, background, border or outline color of the former orange palette
- Verified by a browser check.

#### Scenario: Text and controls are readable
- **WHEN** a primary button, a tag, a number badge, a selected quick tag and a form field are shown
- **THEN** the text contrast is at least 4.5:1, and the field border has at least 3:1 against the field
- Verified by a browser check.

#### Scenario: The suggestion chosen with the arrow keys is visible
- **GIVEN** the recipe form shows tag suggestions
- **WHEN** the user presses the down arrow key
- **THEN** the chosen suggestion has the background `#e6ede2` and the others do not, and its count has a text contrast of at least 4.5:1
- Verified by a browser check.

#### Scenario: Hover is visible on secondary and text buttons
- **WHEN** the pointer is over "Edit" in a detail view or over "Cancel" in the recipe form
- **THEN** the button has the background `#e6ede2`
- Verified by a browser check.

#### Scenario: A disabled stepper button looks inactive
- **GIVEN** kids' favorite is 10 in the recipe form
- **WHEN** the "More" and "Less" buttons are shown
- **THEN** the disabled "More" button has the light border `#e1e7dc` and the active "Less" button has the field border `#7d8b78`
- Verified by a browser check.

#### Scenario: Errors do not depend on color alone
- **WHEN** the recipe form is saved without a name
- **THEN** the field has a red border (`#b91c1c`) and a message with an icon and a text
- Verified by a browser check.

#### Scenario: Toasts are readable
- **WHEN** a recipe is saved, and when a delete fails
- **THEN** the toast has the background `#0f172a` and white text with a contrast of at least 4.5:1, and its icon has at least 3:1
- Verified by a browser check.

#### Scenario: The browser tab shows the sage icon
- **WHEN** the app is open
- **THEN** the page icon is the approved `favicon.svg` of `docs/design/issue-32-sage-colors/`
- Verified by a browser check of the served file.

## MODIFIED Requirements

### Requirement: Layout follows the approved mockups
The overview and the detail view SHALL match the mockups in `docs/design/issue-18-recipe-styling/`, the form, the entry buttons, the dialogs, the error and saving states and the toasts SHALL match the mockups in `docs/design/issue-25-recipe-form/`, and the search, the filter panel, the active filters and the search states SHALL match the mockups in `docs/design/issue-10-recipe-filter/`, at 390, 768 and 1280 px: cards in 1 column below 640 px, 2 columns from 640 px, 3 columns from 1024 px; ingredients and steps text at least 17 px; form inputs at least 16 px and 44 px high; touch targets at least 44 px; text contrast at least 4.5:1. Where the mockups differ in color, the colors of `docs/design/issue-32-sage-colors/` SHALL apply. The interface SHALL use one light color scheme regardless of the system's dark mode setting.

#### Scenario: Manual acceptance against the mockups
- **GIVEN** the application runs locally with at least six recipes
- **WHEN** the overview, a detail view, and the three hint states are opened at 390, 768 and 1280 px, with the system set to dark mode
- **THEN** they match the mockups in layout, font and sizes and `docs/design/issue-32-sage-colors/` in colors, and stay light
- Verified manually by the product owner before merge.

#### Scenario: Manual acceptance of the form against the mockups
- **GIVEN** the application runs locally
- **WHEN** a recipe is created, edited and deleted at 390, 768 and 1280 px, including a missing name, a stopped backend while saving, and leaving with unsaved changes
- **THEN** the pages, states and dialogs match the mockups in `docs/design/issue-25-recipe-form/`
- Verified manually by the product owner before merge.

#### Scenario: Manual acceptance of search and filters against the mockups
- **GIVEN** the application runs locally with at least seven recipes and more than six tags
- **WHEN** the user searches, opens the filter panel, picks a quick tag and a rare tag, narrows each slider with pointer and keyboard, removes chips, and reaches the no-match state at 390, 768 and 1280 px
- **THEN** the overview, the panel and the states match the mockups in `docs/design/issue-10-recipe-filter/`
- Verified manually by the product owner before merge.
