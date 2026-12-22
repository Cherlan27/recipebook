import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConfirmationEventBus from 'primevue/confirmationeventbus'
import ToastEventBus from 'primevue/toasteventbus'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import RecipeDetailView from './RecipeDetailView.vue'
import { routes } from '../router'

function stubFetch(response: Partial<Response> | Error) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response as Response),
    ),
  )
}

function stubRecipe(recipe: unknown) {
  stubFetch({ ok: true, status: 200, json: () => Promise.resolve(recipe) })
}

/** Stubs window.matchMedia so useMinWidth reports the given width (jsdom has none). */
function stubWidth(minWidth: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: minWidth,
      media: '',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  )
}

async function mountDetail(id: number | string = 5) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(`/recipes/${id}`)
  await router.isReady()
  const wrapper = mountWithPrimeVue(RecipeDetailView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

/** Stubs fetch with handlers keyed by "METHOD url". */
function stubMethodApi(handlers: Record<string, { ok: boolean; status: number; json?: () => Promise<unknown> }>) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: { method?: string }) => {
      const handler = handlers[`${init?.method ?? 'GET'} ${url}`]
      if (handler === undefined) return Promise.resolve({ ok: false, status: 404 })
      return Promise.resolve(handler as Response)
    }),
  )
}

/** The confirm options the last confirmation asked for, or null when none was asked. */
function lastConfirm(confirmSpy: Mock) {
  const calls = confirmSpy.mock.calls.filter((call) => call[0] === 'confirm')
  return calls.length === 0 ? null : (calls[calls.length - 1]![1] as Record<string, unknown>)
}

const minimalRecipe = {
  id: 5,
  nr: 12,
  name: 'Bread',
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

const fullRecipe = {
  ...minimalRecipe,
  name: 'Pasta',
  effort: 2,
  time_minutes: 25,
  servings: 4,
  kids_favorite: 7,
  ingredients: '200 g Pasta\n1 Onion',
  steps: 'Boil water\nCook pasta',
  tags: ['Pasta', 'Quick'],
}

/** Maps the tile label to the tile value, e.g. { Time: '45 min', ... }. */
function tiles(root: DOMWrapper<Element> | VueWrapper): Record<string, string> {
  return Object.fromEntries(
    root.findAll('.stat').map((stat) => [stat.find('.label').text(), stat.find('.value').text()]),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('RecipeDetailView', () => {
  it('requests the recipe of the route id', async () => {
    stubWidth(true)
    stubRecipe(fullRecipe)

    await mountDetail(5)

    expect(fetch).toHaveBeenCalledWith('/api/recipes/5')
  })

  it('shows nr, name, tiles, tags, ingredients and steps of a recipe with all fields filled', async () => {
    stubWidth(true)
    stubRecipe(fullRecipe)

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.badge').text()).toBe('12')
    expect(wrapper.find('h1').text()).toBe('Pasta')
    expect(tiles(wrapper)).toEqual({ Time: '25 min', Effort: 'Medium', Serves: '4', Kids: '7/10' })
    expect(wrapper.find('.tags').text()).toContain('Quick')
    expect(wrapper.text()).toContain('200 g Pasta')
    expect(wrapper.text()).toContain('Cook pasta')
  })

  it('shows 7/10 in the Kids tile of a rated recipe', async () => {
    stubWidth(true)
    stubRecipe({ ...minimalRecipe, kids_favorite: 7 })

    const { wrapper } = await mountDetail()

    expect(tiles(wrapper)['Kids']).toBe('7/10')
    expect(wrapper.text()).not.toContain("Kids' favorite")
  })

  it('shows a rating of 0 as 0/10', async () => {
    stubWidth(true)
    stubRecipe({ ...minimalRecipe, kids_favorite: 0 })

    const { wrapper } = await mountDetail()

    expect(tiles(wrapper)['Kids']).toBe('0/10')
  })

  it('shows a dash and no /10 value for an unrated recipe', async () => {
    stubWidth(true)
    stubRecipe(minimalRecipe)

    const { wrapper } = await mountDetail()

    expect(tiles(wrapper)['Kids']).toBe('–')
    expect(wrapper.text()).not.toContain('/10')
  })

  it('shows nr, name and a dash in all four tiles, and nothing else, for a recipe with only the required fields', async () => {
    stubWidth(true)
    stubRecipe(minimalRecipe)

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.badge').text()).toBe('12')
    expect(wrapper.find('h1').text()).toBe('Bread')
    expect(tiles(wrapper)).toEqual({ Time: '–', Effort: '–', Serves: '–', Kids: '–' })
    expect(wrapper.find('.tags').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Ingredients')
    expect(wrapper.text()).not.toContain('Steps')
    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
  })

  it('shows a link back to the overview labelled "All recipes"', async () => {
    stubWidth(true)
    stubRecipe(fullRecipe)

    const { wrapper } = await mountDetail()

    const back = wrapper.find('a.back')
    expect(back.text()).toBe('All recipes')
    expect(back.attributes('href')).toBe('/')
  })

  it('shows ingredients and steps line-wise, one entry per non-empty line, with step numbers as text', async () => {
    stubWidth(true)
    stubRecipe({
      ...minimalRecipe,
      ingredients: '200 g Pasta\n\n1 Onion\n',
      steps: 'Boil water\r\n  \r\nCook pasta',
    })

    const { wrapper } = await mountDetail()

    const ingredients = wrapper.findAll('ul > li').map((item) => item.text())
    const steps = wrapper.findAll('ol > li').map((item) => item.text())
    expect(ingredients).toEqual(['200 g Pasta', '1 Onion'])
    expect(steps).toEqual(['1Boil water', '2Cook pasta'])
  })

  it('shows Ingredients and Steps as tabs on a phone, with ingredients selected first', async () => {
    stubWidth(false)
    stubRecipe({
      ...minimalRecipe,
      ingredients: '200 g Pasta\n1 Onion',
      steps: 'Boil water\nCook pasta\nServe',
    })

    const { wrapper } = await mountDetail()

    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text())).toEqual(['Ingredients (2)', 'Steps (3)'])
    const panels = wrapper.findAll('[role="tabpanel"]')
    expect(panels[0]!.isVisible()).toBe(true)
    expect(panels[0]!.text()).toContain('200 g Pasta')
    expect(panels[1]!.isVisible()).toBe(false)
  })

  it('shows the steps and hides the ingredients when the Steps tab is selected on a phone', async () => {
    stubWidth(false)
    stubRecipe({
      ...minimalRecipe,
      ingredients: '200 g Pasta\n1 Onion',
      steps: 'Boil water\nCook pasta\nServe',
    })

    const { wrapper } = await mountDetail()

    await wrapper.findAll('[role="tab"]')[1]!.trigger('click')
    await flushPromises()

    const panels = wrapper.findAll('[role="tabpanel"]')
    expect(panels[1]!.isVisible()).toBe(true)
    expect(panels[1]!.text()).toContain('Boil water')
    expect(panels[0]!.isVisible()).toBe(false)
  })

  it('shows both parts side by side with their headings and no tabs on a desktop', async () => {
    stubWidth(true)
    stubRecipe({
      ...minimalRecipe,
      ingredients: '200 g Pasta\n1 Onion',
      steps: 'Boil water\nCook pasta\nServe',
    })

    const { wrapper } = await mountDetail()

    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual(['Ingredients', 'Steps'])
  })

  it('shows the steps without tabs on a phone when there are no ingredients', async () => {
    stubWidth(false)
    stubRecipe({ ...minimalRecipe, steps: 'Boil water\nCook pasta' })

    const { wrapper } = await mountDetail()

    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Boil water')
  })

  it('shows a not-found hint with a link to the overview for an unknown recipe', async () => {
    stubWidth(true)
    stubFetch({ ok: false, status: 404 })

    const { wrapper } = await mountDetail(999)

    expect(wrapper.text()).toContain('Recipe not found')
    expect(wrapper.find('a').attributes('href')).toBe('/')
  })

  it('shows the not-found hint, without a request, for an id that is not a positive integer', async () => {
    stubWidth(true)
    stubFetch({ ok: false, status: 422 })

    for (const id of ['abc', '0', '-3', '1.5']) {
      const { wrapper } = await mountDetail(id)

      expect(wrapper.text()).toContain('Recipe not found')
      expect(wrapper.text()).not.toContain('backend is not reachable')
    }
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows a backend-unreachable hint when the backend answers with 500', async () => {
    stubWidth(true)
    stubFetch({ ok: false, status: 500 })

    const { wrapper } = await mountDetail()

    expect(wrapper.text()).toContain('backend is not reachable')
    expect(wrapper.text()).not.toContain('Recipe not found')
  })

  it('offers "Edit", which opens the edit form of this recipe', async () => {
    stubWidth(true)
    stubRecipe(fullRecipe)

    const { wrapper } = await mountDetail(5)

    const edit = wrapper.find('a[href="/recipes/5/edit"]')
    expect(edit.exists()).toBe(true)
    expect(edit.text()).toBe('Edit')
  })

  it('asks for a confirmation naming the recipe, and deletes and toasts after "Delete recipe"', async () => {
    stubWidth(true)
    stubMethodApi({
      'GET /api/recipes/5': { ok: true, status: 200, json: () => Promise.resolve(minimalRecipe) },
      'DELETE /api/recipes/5': { ok: true, status: 204 },
    })
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    const toastSpy = vi.spyOn(ToastEventBus, 'emit')

    const { wrapper, router } = await mountDetail(5)
    await wrapper.find('.detail-actions button').trigger('click')

    const options = lastConfirm(confirmSpy)
    expect(options).not.toBeNull()
    expect(options!['header']).toBe('Delete this recipe?')
    expect(options!['message']).toContain('Bread')
    expect(options!['rejectLabel']).toBe('Keep recipe')
    expect(options!['acceptLabel']).toBe('Delete recipe')
    expect(options!['acceptClass']).toBe('confirm-danger')
    expect(options!['defaultFocus']).toBe('reject')

    await (options!['accept'] as () => Promise<void>)()
    await flushPromises()

    expect(fetch).toHaveBeenCalledWith('/api/recipes/5', { method: 'DELETE' })
    expect(toastSpy).toHaveBeenCalledWith(
      'add',
      expect.objectContaining({ summary: '“Bread” was deleted.' }),
    )
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('stays on the detail view and shows a failure toast when the delete gets no answer', async () => {
    stubWidth(true)
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: { method?: string }) =>
        init?.method === 'DELETE'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : Promise.resolve({
              ok: true,
              status: 200,
              json: () => Promise.resolve(minimalRecipe),
            }),
      ),
    )
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    const toastSpy = vi.spyOn(ToastEventBus, 'emit')

    const { wrapper, router } = await mountDetail(5)
    await wrapper.find('.detail-actions button').trigger('click')

    const options = lastConfirm(confirmSpy)
    await (options!['accept'] as () => Promise<void>)()
    await flushPromises()

    expect(toastSpy).toHaveBeenCalledWith(
      'add',
      expect.objectContaining({
        severity: 'error',
        summary: 'Could not delete the recipe.',
      }),
    )
    expect(router.currentRoute.value.fullPath).toBe('/recipes/5')
    expect(wrapper.text()).toContain('Bread')
  })

  it('sends no delete request and stays on the detail view after "Keep recipe"', async () => {
    stubWidth(true)
    stubMethodApi({
      'GET /api/recipes/5': { ok: true, status: 200, json: () => Promise.resolve(minimalRecipe) },
    })
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')

    const { wrapper, router } = await mountDetail(5)
    await wrapper.find('.detail-actions button').trigger('click')

    const options = lastConfirm(confirmSpy)
    ;(options!['reject'] as () => void)()
    await flushPromises()

    const deleteCalls = (fetch as Mock).mock.calls.filter(
      ([, init]) => (init as { method?: string } | undefined)?.method === 'DELETE',
    )
    expect(deleteCalls).toHaveLength(0)
    expect(router.currentRoute.value.fullPath).toBe('/recipes/5')
    expect(wrapper.text()).toContain('Bread')
  })
})