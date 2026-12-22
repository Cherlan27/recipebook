// PrimeVue 4.5 ships no type declarations for the event bus modules that
// ToastService and ConfirmationService use; tests spy on them.
declare module 'primevue/toasteventbus' {
  const bus: {
    on(type: string, handler: (evt: unknown) => void): void
    off(type: string, handler: (evt: unknown) => void): void
    emit(type: string, evt?: unknown): void
    clear(): void
  }
  export default bus
}

declare module 'primevue/confirmationeventbus' {
  const bus: {
    on(type: string, handler: (evt: unknown) => void): void
    off(type: string, handler: (evt: unknown) => void): void
    emit(type: string, evt?: unknown): void
    clear(): void
  }
  export default bus
}