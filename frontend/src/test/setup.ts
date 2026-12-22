// jsdom has no ResizeObserver; PrimeVue's TabList needs it in its mounted hook.
// Assigned directly (not via vi.stubGlobal) so vi.unstubAllGlobals() in tests keeps it.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}