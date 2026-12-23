import { startClock, TEST_START } from '../../scripts/startClock.mjs'

// Every test file starts on 23 December 2026, 12:00 local time, and the clock
// ticks on; a test that needs another date sets its own (design D4 of #38).
startClock(TEST_START)

// jsdom has no ResizeObserver; PrimeVue's TabList needs it in its mounted hook.
// Assigned directly (not via vi.stubGlobal) so vi.unstubAllGlobals() in tests keeps it.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

// jsdom has no matchMedia; useMinWidth needs it (design D9). Same reason as above.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}
// jsdom has no showModal(). This substitute only opens, focuses and closes; the
// modal behavior is checked in ui-checks/greeting.check.mjs (design D3 of #38).
if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal !== 'function') {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
    this.querySelector<HTMLElement>('[autofocus]')?.focus()
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}
