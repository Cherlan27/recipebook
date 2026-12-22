import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ToastEventBus from 'primevue/toasteventbus'
import ConfirmationEventBus from 'primevue/confirmationeventbus'
import { mountWithPrimeVue } from './test/mountWithPrimeVue'
import App from './App.vue'
import { routes } from './router'

vi.mock('./api/recipes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/recipes')>()),
  fetchRecipes: () => Promise.resolve([]),
}))

async function mountApp() {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/')
  await router.isReady()
  return mountWithPrimeVue(App, { global: { plugins: [router] } })
}

describe('App', () => {
  it('renders the view of the current route', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/')
    await router.isReady()

    const wrapper = mountWithPrimeVue(App, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.html()).not.toBe('')
    expect(router.currentRoute.value.name).toBe('recipe-list')
  })

  it('shows a toast that a view sends after a save or delete, outside the routed view', async () => {
    await mountApp()

    ToastEventBus.emit('add', { severity: 'success', summary: 'Recipe saved.', life: 0 })
    await flushPromises()

    expect(document.body.textContent).toContain('Recipe saved.')
  })

  it('shows a confirmation dialog that a view asks for, outside the routed view', async () => {
    await mountApp()

    ConfirmationEventBus.emit('confirm', {
      header: 'Delete this recipe?',
      message: '“Lentil soup” will be deleted for good.',
      accept: () => undefined,
      reject: () => undefined,
    })
    await flushPromises()

    expect(document.body.textContent).toContain('Delete this recipe?')
    expect(document.body.textContent).toContain('“Lentil soup” will be deleted for good.')
  })
})
