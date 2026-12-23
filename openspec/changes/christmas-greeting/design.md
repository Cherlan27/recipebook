## Context

`App.vue` holds the routed view, the header, toasts and dialogs. `currentUser` is set by the router guard before the first page opens. The mockup is in `docs/design/issue-38-christmas-greeting/`.

## Decisions

### D1: Overlay in `App.vue`, no route
The greeting lies above the routed view, so address, `next` and the login flow stay as they are. Rejected: a route `/christmas` with a redirect, because it interferes with the login flow.

### D2: Decide once, at the first page that is not the login page
`App.vue` decides when the first resolved route other than `login` opens, and keeps the result in memory of the app instance. Before the first navigation the route has no name; that does not count. Rejected: a computed value from date and user, because it would open the greeting past midnight or when the backend returns, in the middle of someone's work (UX review U2).

### D3: Native `<dialog>` with `showModal()` instead of the PrimeVue `Dialog`
`showModal()` makes the page behind inert, so a page that loads later cannot take the focus, and it lies above toasts and PrimeVue overlays without a `z-index`. Focus, Tab and Escape come from the browser. Rejected: PrimeVue `Dialog` (ADR-11), because the page behind stays focusable by script and its card layout and transition would have to be removed. jsdom has no `showModal()`, so the test setup adds a small substitute; real modal behavior is checked in the browser checks.

### D4: Tests start at a fixed date and the clock goes on
The Vitest setup and `scripts/checkUi.mjs` replace `Date` with one that starts on 23 December 2026, 12:00 local time, and keeps ticking. Tests of the greeting set their own date. Rejected: a frozen clock, because countdowns and toast timers read `Date.now()`. Rejected: a switch in the app that turns the greeting off, because tests would then check another app.

### D5: "Not again today" is one local date in `localStorage`
The stored value is the local date (`YYYY-MM-DD`) of the choice; the greeting stays away only while it equals today, so nothing has to be cleaned up. Reading and writing catch every error. Rejected: storing it per account in the backend, because that needs a migration for three days a year.

## Risks

- The change should be live on December 24, 2026. If it is late, it still works on the remaining days and next year.
