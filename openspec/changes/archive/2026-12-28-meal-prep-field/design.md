## Context

See proposal.md for the motivation. Texts, layout and states are in `docs/design/issue-50-meal-prep/` (README, pages, `meal-prep.css`, `ux-review.md`).

## Goals / Non-Goals

**Goals:** one switch that looks and works the same in the form and in the filter panel.

**Non-Goals:** a third state "not set".

## Decisions

**D1 – The switch is an own small component around a native checkbox.** `components/SwitchField.vue` renders `<input type="checkbox" role="switch">` with name and hint as one label, as in the mockups. The name alone is the accessible name (`aria-labelledby`), the hint is the description (`aria-describedby`). Rejected: PrimeVue `ToggleSwitch`. It adds no behavior that the native element lacks (ADR-11 uses components for that), its "off" color has too little contrast on white, and size, colors and the description would all have to be overridden.

**D2 – The filter parameter knows only `true`.** `meal_prep=true` narrows the list, no parameter means all recipes, every other value answers `422`. In the address other values are ignored, as for the other filters. Rejected: `false` as "only recipes without meal prep". Nobody asked for it, and it is easy to misread as "filter off".

**D3 – The body takes only JSON `true` or `false`.** Texts, numbers and `null` answer `422`, so an import with a wrong value fails instead of guessing. A missing field means "no", also when a recipe is replaced: a replace describes the whole recipe, as for `source_url`.

**D4 – The database holds the rule too.** Not null, default 0, and a CHECK for 0 or 1, as the earlier yes/no column `kid_friendly` had. arc42 chapter 08 asks for value ranges in the database.

**D5 – Names.** Column, API field, form field and address parameter are `meal_prep`; in `Filters` it is `mealPrep: boolean`; the element ids are `meal-prep` (form) and `filter-meal-prep` (panel).

## Risks / Trade-offs

- [The filters are listed by hand in several places, and the type check does not find a forgotten one] → tasks.md names each place, and each has a scenario.
