process.env.TZ = 'Europe/Berlin'

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConfirmationEventBus from 'primevue/confirmationeventbus'
import ToastEventBus from 'primevue/toasteventbus'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import { pressDelete } from '../test/pressDelete'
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
  return mountDetailPath(`/recipes/${id}`)
}

/** Mounts the detail view at a full route path, with its query. */
async function mountDetailPath(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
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
  source_url: null,
  meal_prep: false,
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
  vi.useRealTimers()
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

  it('has no button "Delete": the way to the delete is the menu "⋯" (issue #54)', async () => {
    stubWidth(true)
    stubRecipe(fullRecipe)

    const { wrapper } = await mountDetail(5)

    const buttonTexts = wrapper.findAll('button').map((button) => button.text())
    expect(buttonTexts).not.toContain('Delete')
    expect(wrapper.find('.btn-danger-outline').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="More actions"]').exists()).toBe(true)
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
    await pressDelete(wrapper)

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
    await pressDelete(wrapper)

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
    await pressDelete(wrapper)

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
/** The detail view with planned dates, as the recipe page shows them (issue #33). */
describe('the recipe page and its planned days (issue #33)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'))
  })

  /** Stubs the recipe, its planned dates and the day-info/planning API. */
  function stubPlanApi(options: { dates?: string[]; datesFail?: boolean; postStatus?: number } = {}) {
    const { dates = [], datesFail = false, postStatus = 201 } = options
    const store = [...dates]
    return vi.fn((url: string, init?: { method?: string; body?: string }) => {
      if (url === '/api/recipes/5' && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(fullRecipe) })
      }
      if (url === '/api/recipes/5/planned-dates') {
        // A fresh array per answer, as the API does: a shared, mutated array
        // would never trigger the view's reactivity.
        return datesFail
          ? Promise.resolve({ ok: false, status: 500 })
          : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([...store]) })
      }
      if (url.startsWith('/api/plan?')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) })
      }
      if (url === '/api/plan' && init?.method === 'POST') {
        const body = JSON.parse(init.body as string) as { date: string; recipe_id: number }
        store.push(body.date)
        return Promise.resolve(
          postStatus === 201
            ? { ok: true, status: 201, json: () => Promise.resolve({ id: 1, ...body, name: 'Pasta', time_minutes: 25 }) }
            : { ok: false, status: postStatus },
        )
      }
      return Promise.resolve({ ok: false, status: 404 })
    })
  }

  const planRow = (wrapper: VueWrapper) => wrapper.find('.plan-row')
  const planRowText = (wrapper: VueWrapper) => planRow(wrapper).text()

  it('shows "Last planned" with today and "Next planned" with the first day after today', async () => {
    stubWidth(true)
    vi.stubGlobal('fetch', stubPlanApi({ dates: ['2026-12-03', '2026-12-23', '2026-12-29'] }))

    const { wrapper } = await mountDetail(5)

    expect(planRow(wrapper).exists()).toBe(true)
    expect(planRowText(wrapper)).toContain('Last planned')
    expect(planRowText(wrapper)).toContain('Today')
    expect(planRowText(wrapper)).toContain('Next planned')
    expect(planRowText(wrapper)).toContain('Tue 29 Dec')
  })

  it('shows the year only when the planned day lies in another year', async () => {
    stubWidth(true)
    vi.stubGlobal('fetch', stubPlanApi({ dates: ['2025-12-03'] }))

    const { wrapper } = await mountDetail(5)

    expect(planRowText(wrapper)).toContain('Wed 3 Dec 2025')
    expect(planRowText(wrapper)).not.toContain('Next planned')
  })

  it('hides a value without a day', async () => {
    stubWidth(true)
    vi.stubGlobal('fetch', stubPlanApi({ dates: ['2026-12-29'] }))

    const { wrapper } = await mountDetail(5)

    expect(planRowText(wrapper)).not.toContain('Last planned')
    expect(planRowText(wrapper)).toContain('Next planned')
    expect(planRowText(wrapper)).toContain('Tue 29 Dec')
  })

  it('shows the recipe without planned days when they cannot be loaded', async () => {
    stubWidth(true)
    vi.stubGlobal('fetch', stubPlanApi({ datesFail: true }))

    const { wrapper } = await mountDetail(5)

    expect(wrapper.find('h1').text()).toBe('Pasta')
    expect(planRowText(wrapper)).not.toContain('Last planned')
    expect(planRowText(wrapper)).not.toContain('Next planned')
    // The Plan button stays, planning does not need the loaded days.
    expect(planRow(wrapper).find('button').text()).toContain('Plan')
  })

  it('shows the back link "Calendar" to the same week when opened from the calendar', async () => {
    stubWidth(true)
    stubRecipe(fullRecipe)

    const { wrapper } = await mountDetailPath('/recipes/5?week=2026-12-21')

    const back = wrapper.find('a.back')
    expect(back.text()).toBe('Calendar')
    expect(back.attributes('href')).toBe('/calendar?week=2026-12-21')
  })

  it('keeps the back link "All recipes" for an invalid or missing week', async () => {
    stubWidth(true)
    stubRecipe(fullRecipe)

    for (const query of ['', '?week=abc']) {
      const { wrapper } = await mountDetailPath(`/recipes/5${query}`)
      const back = wrapper.find('a.back')
      expect(back.text()).toBe('All recipes')
      expect(back.attributes('href')).toBe('/')
    }
  })

  it('plans a day from the date dialog, closes it, toasts and updates the planned days', async () => {
    stubWidth(true)
    const fetchMock = stubPlanApi({ dates: [] })
    vi.stubGlobal('fetch', fetchMock)

    const { wrapper } = await mountDetail(5)
    const toastSpy = vi.spyOn(ToastEventBus, 'emit')

    await planRow(wrapper).find('button').trigger('click')
    await flushPromises()

    // The dialog opened on the first free day from today: the 23rd.
    const dialog = document.querySelector('.plan-dialog') as HTMLElement
    expect(dialog.textContent).toContain('Plan “Pasta”')
    expect(dialog.textContent).toContain('Plan for 23 Dec')

    // The user chooses the 26th and plans it.
    const cell = [...document.querySelectorAll('td.p-datepicker-day-cell')].find(
      (td) => td.getAttribute('aria-label') === '26' && !td.classList.contains('p-datepicker-other-month'),
    )
    ;(cell!.querySelector('span.p-datepicker-day') as HTMLElement).click()
    await flushPromises()
    ;[...dialog.querySelectorAll<HTMLButtonElement>('.buttons button')].at(-1)!.click()
    await flushPromises()

    const post = fetchMock.mock.calls.find(
      ([, init]) => (init as { method?: string } | undefined)?.method === 'POST',
    )
    expect(JSON.parse((post![1] as { body: string }).body)).toEqual({ date: '2026-12-26', recipe_id: 5 })
    expect(toastSpy).toHaveBeenCalledWith('add', expect.objectContaining({ summary: 'Planned for Sat 26 Dec.' }))
    expect(document.querySelector('.plan-dialog')).toBe(null)
    // The planned days updated: "Next planned" now names the 26th.
    expect(planRowText(wrapper)).toContain('Next planned')
    expect(planRowText(wrapper)).toContain('Sat 26 Dec')
  })

  it('names the planned days of today and later in the delete confirmation', async () => {
    stubWidth(true)
    vi.stubGlobal('fetch', stubPlanApi({ dates: ['2026-12-23', '2026-12-29', '2026-12-30', '2027-01-02', '2027-01-03'] }))
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')

    const { wrapper } = await mountDetail(5)
    await pressDelete(wrapper)

    const options = lastConfirm(confirmSpy)
    expect(options!['message']).toContain('It is still planned for today, Tue 29 Dec and 3 more days.')
    expect(options!['message']).toContain('The calendar keeps its name')
  })

  it('names one further day in the singular in the delete confirmation', async () => {
    // Review R11: exactly one further day reads "1 more day".
    stubWidth(true)
    vi.stubGlobal('fetch', stubPlanApi({ dates: ['2026-12-23', '2026-12-29', '2026-12-30'] }))
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')

    const { wrapper } = await mountDetail(5)
    await pressDelete(wrapper)

    const options = lastConfirm(confirmSpy)
    expect(options!['message']).toContain('It is still planned for today, Tue 29 Dec and 1 more day.')
  })

  it('does not mention the calendar in the delete confirmation when only past days are planned', async () => {
    stubWidth(true)
    vi.stubGlobal('fetch', stubPlanApi({ dates: ['2026-12-01', '2026-12-02'] }))
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')

    const { wrapper } = await mountDetail(5)
    await pressDelete(wrapper)

    const options = lastConfirm(confirmSpy)
    expect(options!['message']).not.toContain('calendar')
  })
})

describe('RecipeDetailView source', () => {
  it('shows the source and the domain link beside the tags (scenario "Recipe with a source")', async () => {
    stubRecipe({ ...fullRecipe, tags: ['main', 'pasta'], source_url: 'https://www.example.com/soup?id=7' })

    const { wrapper } = await mountDetail()

    expect(wrapper.findAll('.tag')).toHaveLength(2)
    expect(wrapper.find('.meta-row .source-label').text()).toBe('Source')
    const link = wrapper.find('.source a')
    expect(link.attributes('href')).toBe('https://www.example.com/soup?id=7')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(link.find('.domain').text()).toBe('example.com')
    // The accessible name adds "(opens in a new tab)" for screen readers.
    expect(link.text()).toBe('example.com (opens in a new tab)')
  })

  it('shows the source without an empty tag list (scenario "Source without tags")', async () => {
    stubRecipe({ ...minimalRecipe, source_url: 'https://www.example.com/soup' })

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.tags').exists()).toBe(false)
    expect(wrapper.find('.source a').attributes('href')).toBe('https://www.example.com/soup')
  })

  it('shows no source and no link to another page (scenario "Recipe without a source")', async () => {
    stubRecipe(fullRecipe)

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.source').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Source')
    expect(wrapper.find('a[target="_blank"]').exists()).toBe(false)
  })

  it('renders no meta row at all for a recipe without tags and source', async () => {
    stubRecipe(minimalRecipe)

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.meta-row').exists()).toBe(false)
  })
})

describe('RecipeDetailView meal prep', () => {
  it('shows the mark before the tags (scenario "Recipe for meal prep")', async () => {
    stubWidth(true)
    stubRecipe({ ...fullRecipe, meal_prep: true, tags: ['main', 'pasta'] })

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.tags').text()).toBe('Meal prep mainpasta')
    expect(wrapper.find('.tags .mark').text()).toBe('Meal prep')
  })

  it('shows the mark without tags and without a source (scenario "Mark without tags and source")', async () => {
    stubWidth(true)
    stubRecipe({ ...minimalRecipe, meal_prep: true })

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.tags .mark').text()).toBe('Meal prep')
    expect(wrapper.findAll('.tags .tag')).toHaveLength(0)
    expect(wrapper.find('.source').exists()).toBe(false)
  })

  it('shows no mark for a recipe that is not for meal prep (scenario "Recipe not for meal prep")', async () => {
    stubWidth(true)
    stubRecipe(minimalRecipe)

    const { wrapper } = await mountDetail()

    expect(wrapper.text()).not.toContain('Meal prep')
    expect(wrapper.find('.meta-row').exists()).toBe(false)
  })
})

describe('RecipeDetailView photo', () => {
  it('shows the large photo with the alt text of the recipe name', async () => {
    stubWidth(true)
    stubRecipe({ ...minimalRecipe, photo: 'tok1' })

    const { wrapper } = await mountDetail()

    const image = wrapper.find('.hero-photo img.photo')
    expect(image.attributes('src')).toBe('/api/recipes/5/photo?size=large&v=tok1')
    expect(image.attributes('alt')).toBe('Photo of Bread')
  })

  it('shows no photo and no placeholder without a photo', async () => {
    stubWidth(true)
    stubRecipe(minimalRecipe)

    const { wrapper } = await mountDetail()

    expect(wrapper.find('.hero-photo').exists()).toBe(false)
    expect(wrapper.find('.hero-main.has-photo').exists()).toBe(false)
  })

  it('shows "Photo could not be loaded" when the image request fails', async () => {
    stubWidth(true)
    stubRecipe({ ...minimalRecipe, photo: 'tok1' })

    const { wrapper } = await mountDetail()
    await wrapper.find('.hero-photo img').trigger('error')

    expect(wrapper.find('.hero-photo img').exists()).toBe(false)
    expect(wrapper.find('.hero-photo').text()).toContain('Photo could not be loaded')
    expect(wrapper.find('h1').text()).toBe('Bread')
  })
})
