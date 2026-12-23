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