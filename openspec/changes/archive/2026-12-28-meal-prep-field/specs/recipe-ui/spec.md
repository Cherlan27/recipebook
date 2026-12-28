## ADDED Requirements

### Requirement: Meal prep is set in the form
The form SHALL have a switch "Meal prep" at the end of the section "Details", below "Effort", with the hint "Turn on if the dish is good to cook ahead." It SHALL be off for a new recipe and show the stored value when a recipe is edited. A change of the switch SHALL count as an unsaved change.

#### Scenario: Recipe for meal prep is created
- **WHEN** the user enters a name, turns the switch on and creates the recipe
- **THEN** the API receives `meal_prep` `true`
- **AND** without touching the switch it receives `false`

#### Scenario: Meal prep is switched off
- **GIVEN** the edit form of a recipe for meal prep
- **THEN** the switch is on
- **WHEN** the user turns it off and saves
- **THEN** the API receives `meal_prep` `false`

#### Scenario: Leaving with a changed switch
- **GIVEN** the user changed only the switch
- **WHEN** the user activates "Cancel"
- **THEN** the question "Discard your changes?" appears

### Requirement: The meal prep switch works for every input
In the form and in the filter panel the control SHALL be a switch for assistive technology with the name "Meal prep" and its hint as description. The space key and a click or tap on the switch, the name or the hint SHALL toggle it. Its hit area SHALL be at least 44 px high, and the keyboard focus SHALL be visible. Its state SHALL be visible without color.

#### Scenario: Name and hint for screen readers
- **WHEN** the form and the filter panel are shown
- **THEN** each has one switch with the accessible name "Meal prep" and its hint as accessible description

#### Scenario: Pointer, touch and keyboard
- **WHEN** the user taps the switch, then its name, then its hint, and then presses the space key while it has the focus
- **THEN** the switch changes its state each time, in the form and in the filter panel
- **AND** the focused switch has a visible outline, and its hit area is at least 44 px high
- Verified by a browser check.

### Requirement: The recipe page marks dishes for meal prep
The detail view of a recipe for meal prep SHALL show the mark "Meal prep" with an icon as the first entry of the tag row. For other recipes the page SHALL look as before.

#### Scenario: Recipe for meal prep
- **GIVEN** a recipe for meal prep with the tags "main" and "pasta"
- **WHEN** its detail view is opened
- **THEN** the tag row shows "Meal prep", "main" and "pasta" in this order

#### Scenario: Mark without tags and source
- **GIVEN** a recipe for meal prep without tags and without a source
- **WHEN** its detail view is opened
- **THEN** it shows the mark, no tag and no source

#### Scenario: Recipe not for meal prep
- **WHEN** the detail view of a recipe that is not for meal prep is opened
- **THEN** it shows no "Meal prep"
- **AND** with neither tags nor a source there is no empty tag row

#### Scenario: Layout of the mark at each width
- **GIVEN** a recipe for meal prep with six tags and a source
- **WHEN** its detail view is opened at 320, 390, 768 and 1280 px
- **THEN** the page does not scroll sideways, and the mark stands at the start of the first line of the tags
- **AND** the distance between tiles and tag row is the same as for a recipe that is not for meal prep
- Verified by a browser check.

### Requirement: Meal prep is filtered by a switch
The filter panel SHALL show the switch "Meal prep" between the tags and the time, with the hint "Show only recipes to cook ahead." Turned on, it SHALL at once show only recipes for meal prep; turned off, it SHALL not filter. It SHALL count as one active filter and SHALL appear as a removable chip "Meal prep" after the tag chips. The address SHALL carry it as `meal_prep=true`; other values in the address SHALL be ignored. "Clear all" and "Clear search and filters" SHALL turn it off.

#### Scenario: Switch filters at once
- **WHEN** the user turns the switch on in the panel
- **THEN** the list is requested with `meal_prep=true`, the address contains `meal_prep=true`, and the "Filters" button shows 1
- **WHEN** the user turns it off
- **THEN** the list is requested without `meal_prep`, and the address does not contain it

#### Scenario: Address restores the switch
- **WHEN** the user opens `#/?tags=main&meal_prep=true&time=15-60`
- **THEN** the switch in the panel is on, the chips are "main", "Meal prep" and "15–60 min" in this order, and the "Filters" button shows 3

#### Scenario: Meal prep chip removed
- **GIVEN** the filters "main" and "Meal prep"
- **WHEN** the user removes the chip "Meal prep"
- **THEN** the list is requested with `tags=main` only, and the switch in the panel is off

#### Scenario: Clear all resets the switch
- **GIVEN** the filter "Meal prep" is active
- **WHEN** the user activates "Clear all" in the panel, "Clear all" beside the chips, or "Clear search and filters"
- **THEN** the switch is off, and the list is requested without `meal_prep`

#### Scenario: Invalid meal prep value in the address
- **WHEN** the user opens `#/?meal_prep=yes` or `#/?meal_prep=false`
- **THEN** the overview shows all recipes and no chip

### Requirement: The meal prep layout follows the approved mockups
The switch and the mark SHALL match the mockups in `docs/design/issue-50-meal-prep/` at 390, 768 and 1280 px. In the form the switch SHALL stand left of its name. In the filter panel the name SHALL start at the left edge of the other group names, and the switch SHALL end at the right edge of their values. The cards of the overview SHALL NOT show meal prep.

#### Scenario: Place of the switch in the panel
- **WHEN** the filter panel is opened at 320, 390 and 1280 px
- **THEN** the panel does not scroll sideways, the left edges of "Meal prep" and "Time" are equal, and the right edges of the switch and the value of "Time" are equal
- **AND** at 360×640 px the switch is visible without scrolling the panel
- Verified by a browser check.

#### Scenario: Contrast of the switch and the mark
- **WHEN** the form, the filter panel and the page of a recipe for meal prep are shown
- **THEN** the mark, the name and the hint of the switch have a contrast of at least 4.5:1
- **AND** the switch has at least 3:1 against its background, on and off
- Verified by a browser check.

#### Scenario: Cards stay as they are
- **GIVEN** the list answer contains a recipe with `meal_prep` `true`
- **THEN** its card does not show "Meal prep"

#### Scenario: Manual acceptance of meal prep
- **GIVEN** the application runs locally
- **WHEN** a recipe is marked for meal prep, opened, found with the filter and changed back at 390, 768 and 1280 px
- **THEN** the pages match the mockups
- Verified manually by the product owner before merge.
