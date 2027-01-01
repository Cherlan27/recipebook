## Decisions

### D1: The menu is own markup, not the PrimeVue `Menu`

- Choice: a small component `RecipeMenu.vue` with the button, a list with `role="menu"` and one `role="menuitem"` button. It emits `delete`.
- Reason: ADR-11 uses PrimeVue where it adds behavior. Tried in the browser on 2027-01-01, the popup `Menu` differs from the approved behavior: no entry is active after opening, so Enter does nothing and leaves the menu open; after a click on the entry and "Keep recipe" the focus is on `body`; Tab from the menu leaves the page order.
- Rejected: PrimeVue `Menu` with workarounds. It needs an internal method (`changeFocusedOptionIndex`), its own focus handling and overrides for the 44 px entry.

### D2: The focus moves to "⋯" before the confirmation opens

- Choice: a press on the entry focuses "⋯", closes the menu, and then emits `delete`.
- Reason: the PrimeVue dialog remembers the focused element when it opens and returns the focus there on every way out. So one rule covers "Keep recipe", Escape and a failed delete.
- Rejected: setting the focus in `accept`, `reject` and `onHide`. Three places, and the dialog sets the focus after them.

### D3: A press outside is a `pointerdown` on the document

- Choice: the listener exists only while the menu is open and is removed when the component goes away.
- Reason: Safari on the iPhone does not send `click` to the document for a tap on plain text.
