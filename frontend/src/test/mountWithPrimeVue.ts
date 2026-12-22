import { mount, type ComponentMountingOptions, type VueWrapper } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import type { Component } from 'vue'
import { preset } from '../theme'

// Light mode only: darkModeSelector false ignores the system setting (ADR-11).
const primeVuePlugin: [typeof PrimeVue, object] = [
  PrimeVue,
  { theme: { preset, options: { darkModeSelector: false } } },
]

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
      plugins: [primeVuePlugin, ...(global?.plugins ?? [])],
    },
  })
}