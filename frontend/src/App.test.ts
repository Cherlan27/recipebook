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
  fetchRecipes: () => Promise.resolve({ items: [], total: 0 }),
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

  it('shows the recipe when navigating from the new form to the edit form of another recipe', async () => {
    // The router reuses the component between the two form routes; the keyed
    // RouterView must re-create it so the edit form loads its recipe (review R4).
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve(
              url === '/api/tags'
                ? []
                : url === '/api/recipes/1'
                ? {
                    id: 1,
                    nr: 1,
                    name: 'Pasta',
                    effort: null,
                    time_minutes: null,
                    servings: null,
                    kids_favorite: null,
                    ingredients: null,
                    steps: null,
                    tags: [],
                    created_at: '2026-10-01T10:00:00',
                    updated_at: '2026-10-01T10:00:00',
                  }
                : { items: [], total: 0 },
            ),
        }),
      ),
    )
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/recipes/new')
    await router.isReady()

    const wrapper = mountWithPrimeVue(App, { global: { plugins: [router] } })
    await flushPromises()
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('')

    await router.push('/recipes/1/edit')
    await flushPromises()
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Pasta')

    vi.unstubAllGlobals()
  })

  it('keeps the same view instance when only the query changes (R9)', async () => {
    // The filters are part of the address; keying the RouterView by the full
    // path would re-create the overview on every filter change.
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ items: [], total: 0 }) })))
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/')
    await router.isReady()

    const wrapper = mountWithPrimeVue(App, { global: { plugins: [router] } })
    await flushPromises()
    const before = wrapper.find('main').element

    await router.push('/?q=soup&tags=main')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/?q=soup&tags=main')
    expect(wrapper.find('main').element).toBe(before)
    vi.unstubAllGlobals()
  })

  it('re-creates the view when the path changes (R9)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ items: [], total: 0 }) })),
    )
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/')
    await router.isReady()

    const wrapper = mountWithPrimeVue(App, { global: { plugins: [router] } })
    await flushPromises()
    const list = wrapper.find('main').element

    await router.push('/recipes/new')
    await flushPromises()

    expect(wrapper.find('#name').exists()).toBe(true)
    expect(wrapper.find('main').element).not.toBe(list)
    vi.unstubAllGlobals()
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
