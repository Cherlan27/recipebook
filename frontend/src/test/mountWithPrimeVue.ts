import { mount, type ComponentMountingOptions, type VueWrapper } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import ToastService from 'primevue/toastservice'
import type { Component } from 'vue'
import { preset } from '../theme'

// Light mode only: darkModeSelector false ignores the system setting (ADR-11).
// The locale matches main.ts: the month view starts on Monday (review R10).
const primeVuePlugin: [typeof PrimeVue, object] = [
  PrimeVue,
  { locale: { firstDayOfWeek: 1 }, theme: { preset, options: { darkModeSelector: false } } },
]

// Toast and confirmation services, as registered in main.ts (design D6).
const services = [ToastService, ConfirmationService]

/**
 * Mounts a component with the PrimeVue plugin and the app theme (design D7),
 * keeping any other global mount options such as the router plugin.
 */
export function mountWithPrimeVue(
  component: Component,
  options: ComponentMountingOptions<any> = {},
): VueWrapper {
  const { global, ...rest } = options
  return mount(component, {
    ...rest,
    global: {
      ...global,
      plugins: [primeVuePlugin, ...services, ...(global?.plugins ?? [])],
    },
  })
}