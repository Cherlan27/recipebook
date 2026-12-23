---
title: "A message with Undo outlives the calendar page that made it, so every plan change must reach the page that is open now"
author: Lukas
date: 2026-12-23
branch: issue-33-week-calendar
id: l-2050fb30
scope: repo
status: active
src: agent
touches:
  - openspec/changes/week-calendar/.openspec.yaml
  - openspec/changes/week-calendar/design.md
  - openspec/changes/week-calendar/proposal.md
  - openspec/changes/week-calendar/review.md
  - openspec/changes/week-calendar/specs/calendar-ui/spec.md
  - openspec/changes/week-calendar/specs/login-ui/spec.md
  - openspec/changes/week-calendar/specs/meal-plan-api/spec.md
  - openspec/changes/week-calendar/specs/recipe-ui/spec.md
  - openspec/changes/week-calendar/tasks.md
  - openspec/specs/login-ui/spec.md
---

## Decided
Page changes re-create the calendar, but its messages with "Undo" or "Try again" stay on screen and still call the old page. A gone page changes the plan, loads nothing itself, and tells the calendar that is open to load its week again. The remembered scroll position is used or dropped the first time a calendar page places itself.

## Tried and ruled out
- Only blocking loads after the page is gone: "Undo" saves the recipe on the server, but the open calendar does not show it.
- Stopping a running week request when an entry is removed, without starting it again: a week that is still loading stays empty for good.
- Scrolling to the current day on each load: the phone moves away from the day the user is editing.

## Watch out
- Unit tests of the page alone stay green for all of these. Only browser checks that leave for a recipe and come back find them.
- The dialog component of the library ignores a style class given as a property; the class has to go through its pass-through options.

In the code: `frontend/src/views/CalendarView.vue` (`leaving`, `notePlanChange`, `placedOnce`, `afterLoad`), `frontend/src/App.vue` (`RouterView` with a key), `frontend/src/components/ToastActionMessage.vue`, `pt.root.class` in `frontend/src/components/RecipePickerDialog.vue`, `frontend/ui-checks/calendar.check.mjs`.
