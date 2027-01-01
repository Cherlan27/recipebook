import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { flushPromises, type DOMWrapper } from '@vue/test-utils'
import { RouterView, createMemoryHistory, createRouter } from 'vue-router'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import { routes } from '../router'

function response(status: number, body?: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

/**
 * Stubs fetch: the recipe list answers the envelope of `list` (or the given
 * error), the tag list answers `tags`, everything else 404. Returns the mock
 * so tests can assert the requested URLs.
 */
const detailOf = (item: ReturnType<typeof recipe>) => ({
  ...item,
  servings: null,
  ingredients: null,
  steps: null,
  created_at: '2026-10-01T10:00:00',
  updated_at: '2026-10-01T10:00:00',
})

function stubApi(options: { list?: unknown; tags?: unknown[] } = {}) {
  const fetchMock = vi.fn((url: string) => {
    if (url.startsWith('/api/tags')) {
      return Promise.resolve(response(200, options.tags ?? []))
    }
    const detailMatch = /^\/api\/recipes\/(\d+)$/.exec(url)
    if (detailMatch !== null) {
      const items = Array.isArray(options.list) ? options.list : []
      const item = items.find((entry) => entry.id === Number(detailMatch[1]))
      return Promise.resolve(
        item === undefined ? response(404) : response(200, detailOf(item)),
      )
    }
    if (url.startsWith('/api/recipes')) {
      const list = options.list
      if (list instanceof Error) return Promise.reject(list)
      return Promise.resolve(response(200, list ?? { items: [], total: 0 }))
    }
    return Promise.resolve(response(404))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function stubRecipes(items: unknown[], total?: number) {
  return stubApi({ list: { items, total: total ?? items.length } })
}

function stubFetchError(error: Error) {
  return stubApi({ list: error })
}

async function mountOverview(path = '/') {
  // jsdom has no matchMedia; the filter panel's position needs it (design D9).
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: false,
      media: '',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  )
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const host = document.createElement('div')
  document.body.appendChild(host)
  const wrapper = mountWithPrimeVue(RouterView, {
    global: { plugins: [router] },
    attachTo: host,
  })
  await flushPromises()
  return { wrapper, router }
}

const recipe = (id: number, nr: number, name: string, rest: object = {}) => ({
  id,
  nr,
  name,
  effort: null,
  time_minutes: null,
  kids_favorite: null,
  tags: [],
  ...rest,
})

/** The list URL(s) the fetch mock was called with, without the tags part. */
function listUrls(fetchMock: Mock): string[] {
  return fetchMock.mock.calls
    .map(([url]) => url as string)
    .filter((url) => url.startsWith('/api/recipes'))
}

/** Maps the tile label to the tile value of a card, e.g. { Time: '45 min', ... }. */
function tiles(card: DOMWrapper<Element>): Record<string, string> {
  return Object.fromEntries(
    card.findAll('.stat').map((stat) => [stat.find('.label').text(), stat.find('.value').text()]),
  )
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('RecipeListView', () => {
  it('shows one card per recipe in the returned order, with nr, name, tiles and tags', async () => {
    stubRecipes([
      recipe(1, 3, 'Soup', { time_minutes: 20, effort: 1, kids_favorite: 5, tags: ['soup'] }),
      recipe(2, 7, 'Pasta', { tags: ['quick'] }),
      recipe(3, 12, 'Curry'),
    ])

    const { wrapper } = await mountOverview()

    const cards = wrapper.findAll('.card')
    expect(cards).toHaveLength(3)
    expect(cards.map((card) => card.find('.badge').text())).toEqual(['3', '7', '12'])
    expect(cards.map((card) => card.find('.name').text())).toEqual(['Soup', 'Pasta', 'Curry'])
    for (const card of cards) {
      expect(Object.keys(tiles(card))).toEqual(['Time', 'Effort', 'Kids'])
    }
    expect(cards[0]!.find('.tags').text()).toContain('soup')
    expect(cards[1]!.find('.tags').text()).toContain('quick')
  })

  it('shows a dash in all tiles and no tags for a recipe with only the required fields', async () => {
    stubRecipes([recipe(1, 3, 'Soup')])

    const { wrapper } = await mountOverview()

    const card = wrapper.find('.card')
    expect(tiles(card)).toEqual({ Time: '–', Effort: '–', Kids: '–' })
    expect(card.find('.tags').exists()).toBe(false)
  })

  it('shows effort 1, 2, 3 and null as Easy, Medium, Elaborate and a dash', async () => {
    stubRecipes([
      recipe(1, 1, 'A', { effort: 1 }),
      recipe(2, 2, 'B', { effort: 2 }),
      recipe(3, 3, 'C', { effort: 3 }),
      recipe(4, 4, 'D', { effort: null }),
    ])

    const { wrapper } = await mountOverview()

    expect(wrapper.findAll('.card').map((card) => tiles(card)['Effort'])).toEqual([
      'Easy',
      'Medium',
      'Elaborate',
      '–',
    ])
  })

  it('shows the kids rating as 7/10 in the Kids tile, without a label prefix', async () => {
    stubRecipes([recipe(1, 3, 'Soup', { kids_favorite: 7 })])

    const { wrapper } = await mountOverview()

    const card = wrapper.find('.card')
    expect(tiles(card)['Kids']).toBe('7/10')
    expect(card.text()).not.toContain("Kids' favorite")
  })

  it('shows a rating of 0 as 0/10', async () => {
    stubRecipes([recipe(1, 3, 'Liver', { kids_favorite: 0 })])

    const { wrapper } = await mountOverview()

    expect(tiles(wrapper.find('.card'))['Kids']).toBe('0/10')
  })

  it('shows a dash and no /10 value for an unrated recipe', async () => {
    stubRecipes([recipe(1, 3, 'Soup')])

    const { wrapper } = await mountOverview()

    const card = wrapper.find('.card')
    expect(tiles(card)['Kids']).toBe('–')
    expect(card.text()).not.toContain('/10')
  })

  it('links each recipe to its detail view by id', async () => {
    stubRecipes([recipe(5, 12, 'Pasta')])

    const { wrapper, router } = await mountOverview()
    await wrapper.find('.card').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/recipes/5')
  })

  it('shows a hint and no entries when there are no recipes', async () => {
    stubRecipes([])

    const { wrapper } = await mountOverview()

    expect(wrapper.text()).toContain('No recipes yet')
    expect(wrapper.findAll('li')).toHaveLength(0)
  })

  it('hides the search field and the "Filters" button when the database is empty', async () => {
    stubRecipes([])

    const { wrapper } = await mountOverview()

    expect(wrapper.find('.toolbar').exists()).toBe(false)
    expect(wrapper.find('.filter-btn').exists()).toBe(false)
    expect(wrapper.text()).toContain('No recipes yet')
  })

  it('offers "New recipe" in the title row, which opens the empty form', async () => {
    stubRecipes([recipe(1, 3, 'Soup')])

    const { wrapper, router } = await mountOverview()
    const link = wrapper.find('.page-title a')
    expect(link.text()).toBe('New recipe')
    expect(link.attributes('href')).toBe('/recipes/new')

    await link.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
  })

  it('offers "New recipe" also in the empty-database hint', async () => {
    stubRecipes([])

    const { wrapper, router } = await mountOverview()
    const link = wrapper.find('.message a')
    expect(link.text()).toBe('New recipe')
    expect(link.attributes('href')).toBe('/recipes/new')

    await link.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
  })

  it('shows a backend-unreachable hint on a network error, not the empty-database hint', async () => {
    stubFetchError(new TypeError('Failed to fetch'))

    const { wrapper } = await mountOverview()

    expect(wrapper.text()).toContain('backend is not reachable')
    expect(wrapper.text()).not.toContain('No recipes yet')
  })

  it('shows a "Try again" button on the backend-unreachable hint', async () => {
    stubFetchError(new TypeError('Failed to fetch'))

    const { wrapper } = await mountOverview()

    expect(wrapper.find('button').text()).toBe('Try again')
  })

  it('requests the list again and shows the card when "Try again" is clicked', async () => {
    let calls = 0
    const fetchMock = vi.fn((url: string) => {
      if (url.startsWith('/api/tags')) return Promise.resolve(response(200, []))
      calls += 1
      return calls === 1
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve(response(200, { items: [recipe(1, 3, 'Soup')], total: 1 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    const { wrapper } = await mountOverview()
    expect(wrapper.text()).toContain('backend is not reachable')

    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(listUrls(fetchMock)).toHaveLength(2)
    expect(wrapper.text()).not.toContain('backend is not reachable')
    expect(wrapper.find('.card').text()).toContain('Soup')
  })

  it('requests the list with the parameters of the address', async () => {
    const fetchMock = stubRecipes([recipe(1, 3, 'Soup')])

    await mountOverview('/?q=soup&tags=main&tags=pasta&time=15-60')

    expect(listUrls(fetchMock)).toEqual(['/api/recipes?q=soup&tags=main&tags=pasta&time=15-60'])
  })

  it('restores the search field and the filter chips from the address', async () => {
    stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?q=soup&tags=main&time=15-60')

    expect((wrapper.find('.search input').element as HTMLInputElement).value).toBe('soup')
    const chips = wrapper.findAll('.active-filters .chip')
    expect(chips.map((chip) => chip.text())).toEqual(['main', '15–60 min'])
  })

  it('ignores invalid address values and requests the list without them', async () => {
    const fetchMock = stubRecipes([])

    const { wrapper } = await mountOverview('/?time=60-15&effort=x')

    expect(listUrls(fetchMock)).toEqual(['/api/recipes'])
    expect(wrapper.findAll('.active-filters .chip')).toHaveLength(0)
  })

  it('shows the count "T recipes" without filters in a live region', async () => {
    stubRecipes([recipe(1, 1, 'A'), recipe(2, 2, 'B')], 7)

    const { wrapper } = await mountOverview()

    const count = wrapper.find('.result-count')
    expect(count.text()).toBe('7 recipes')
    expect(count.attributes('role')).toBe('status')
  })

  it('shows the count "N of T recipes" while a filter is active', async () => {
    stubRecipes([recipe(1, 1, 'A')], 7)

    const { wrapper } = await mountOverview('/?tags=main')

    expect(wrapper.find('.result-count').text()).toBe('1 of 7 recipes')
  })

  it('shows the number of active filters on the "Filters" button', async () => {
    stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?tags=main&time=15-60')

    expect(wrapper.find('.filter-btn .count').text()).toBe('2')
    expect(wrapper.find('.filter-btn').attributes('aria-label')).toBe('Filters, 2 active')
  })

  it('requests the list once after typing stops, with the typed text', async () => {
    const fetchMock = stubRecipes([recipe(1, 2, 'Lentil soup')])
    vi.useFakeTimers()

    const { wrapper } = await mountOverview()
    await wrapper.find('.search input').setValue('soup')
    await vi.advanceTimersByTimeAsync(299)
    expect(listUrls(fetchMock)).toHaveLength(1) // only the initial request

    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()

    expect(listUrls(fetchMock)).toHaveLength(2)
    expect(listUrls(fetchMock)[1]).toBe('/api/recipes?q=soup')
    expect(wrapper.find('.card').text()).toContain('Lentil soup')
  })

  it('does not let the pending search timer change the address after leaving the overview (R1)', async () => {
    const fetchMock = stubRecipes([recipe(1, 3, 'Soup')])
    vi.useFakeTimers()

    const { wrapper, router } = await mountOverview()
    await wrapper.find('.search input').setValue('sou')
    await vi.advanceTimersByTimeAsync(100)
    await router.push('/recipes/1')
    await flushPromises()

    // The overview is gone; the timer must not fire a replace onto the detail address.
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/recipes/1')
    expect(listUrls(fetchMock).some((url) => url.includes('q='))).toBe(false)
  })

  it('keeps a pending search when a chip is removed and applies both (R2)', async () => {
    const fetchMock = stubRecipes([], 7)
    vi.useFakeTimers()

    const { wrapper } = await mountOverview('/?tags=main&time=15-60')
    await wrapper.find('.search input').setValue('sou')
    const removeTime = wrapper
      .findAll('.active-filters .chip button')
      .find((button) => button.attributes('aria-label') === 'Remove filter 15–60 min')!
    await removeTime.trigger('click')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()

    // The typed text survives and both changes are applied, once each.
    expect((wrapper.find('.search input').element as HTMLInputElement).value).toBe('sou')
    expect(listUrls(fetchMock)).toEqual([
      '/api/recipes?tags=main&time=15-60',
      '/api/recipes?q=sou&tags=main',
    ])
  })

  it('keeps a pending search when a panel filter change lands and applies both (R2)', async () => {
    const fetchMock = stubApi({
      list: { items: [], total: 7 },
      tags: [
        { name: 'main', recipes: 4 },
        { name: 'pasta', recipes: 3 },
      ],
    })
    vi.useFakeTimers()

    const { wrapper } = await mountOverview('/?tags=main')
    await wrapper.find('.search input').setValue('sou')
    await wrapper.find('.filter-btn').trigger('click')
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()

    const pasta = [...document.querySelectorAll('.p-drawer .opt')].find((button) =>
      button.textContent?.includes('pasta'),
    )!
    pasta.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()

    expect((wrapper.find('.search input').element as HTMLInputElement).value).toBe('sou')
    expect(listUrls(fetchMock).at(-1)).toBe('/api/recipes?q=sou&tags=main&tags=pasta')
  })

  it('clears the search field and requests the list without q at once', async () => {
    const fetchMock = stubRecipes([recipe(1, 3, 'Soup')])

    const { wrapper } = await mountOverview('/?q=soup')
    expect(listUrls(fetchMock)).toHaveLength(1)

    await wrapper.find('.search .clear').trigger('click')
    await flushPromises()

    expect((wrapper.find('.search input').element as HTMLInputElement).value).toBe('')
    expect(listUrls(fetchMock)).toHaveLength(2)
    expect(listUrls(fetchMock)[1]).toBe('/api/recipes')
  })

  it('removes one chip and requests the list with the remaining filters', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper, router } = await mountOverview('/?tags=main&time=15-60')
    const removeTime = wrapper
      .findAll('.active-filters .chip button')
      .find((button) => button.attributes('aria-label') === 'Remove filter 15–60 min')
    await removeTime!.trigger('click')
    await flushPromises()

    expect(listUrls(fetchMock)).toHaveLength(2)
    expect(listUrls(fetchMock)[1]).toBe('/api/recipes?tags=main')
    // The address is replaced, not added to (design D6).
    expect(router.currentRoute.value.fullPath).toBe('/?tags=main')
  })

  it('removes a chip and a range and clears all with "Clear all"', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?tags=main&effort=1-2')
    await wrapper.find('.active-filters .link-btn').trigger('click')
    await flushPromises()

    expect(listUrls(fetchMock)).toHaveLength(2)
    expect(listUrls(fetchMock)[1]).toBe('/api/recipes')
    expect(wrapper.findAll('.active-filters .chip')).toHaveLength(0)
  })

  it('keeps the filters when going back from a recipe', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.startsWith('/api/tags')) return Promise.resolve(response(200, []))
      if (url.startsWith('/api/recipes/')) {
        return Promise.resolve(response(200, { ...recipe(1, 3, 'Soup'), id: 1, nr: 3 }))
      }
      return Promise.resolve(response(200, { items: [recipe(1, 3, 'Soup')], total: 1 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    const { wrapper, router } = await mountOverview('/?tags=main')
    await wrapper.find('.card').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/recipes/1')

    await router.back()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/?tags=main')
    expect((wrapper.find('.search input').element as HTMLInputElement).value).toBe('')
    expect(listUrls(fetchMock).filter((url) => !url.includes('/1'))).toEqual([
      '/api/recipes?tags=main',
      '/api/recipes?tags=main',
    ])
  })

  it('restores the meal prep switch and its chip from the address (scenario "Address restores the switch")', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?tags=main&meal_prep=true&time=15-60')

    expect(listUrls(fetchMock)).toContain('/api/recipes?tags=main&time=15-60&meal_prep=true')
    expect(wrapper.findAll('.active-filters .chip').map((chip) => chip.text())).toEqual([
      'main',
      'Meal prep',
      '15–60 min',
    ])
    expect(wrapper.find('.filter-btn .count').text()).toBe('3')
    expect(wrapper.find('.filter-btn').attributes('aria-label')).toBe('Filters, 3 active')
  })

  it('requests the list without the flag for another meal prep value in the address (scenario "Invalid meal prep value in the address")', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?meal_prep=yes')

    expect(listUrls(fetchMock)).toContain('/api/recipes')
    expect(wrapper.find('.active-filters').exists()).toBe(false)
  })

  it('removes the meal prep chip and requests the list with the other filters only (scenario "Meal prep chip removed")', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper, router } = await mountOverview('/?tags=main&meal_prep=true')
    const removeMealPrep = wrapper
      .findAll('.active-filters .chip button')
      .find((button) => button.attributes('aria-label') === 'Remove filter Meal prep')
    await removeMealPrep!.trigger('click')
    await flushPromises()

    expect(listUrls(fetchMock).at(-1)).toBe('/api/recipes?tags=main')
    expect(router.currentRoute.value.fullPath).toBe('/?tags=main')
    // The switch in the panel is off: the panel reads the new filters (R9).
    await wrapper.find('.filter-btn').trigger('click')
    await flushPromises()
    expect(
      document.querySelector<HTMLInputElement>('#filter-meal-prep')?.checked,
    ).toBe(false)
  })

  it('clears the meal prep flag with "Clear all" beside the chips (scenario "Clear all resets the switch")', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?meal_prep=true')
    await wrapper.find('.active-filters .link-btn').trigger('click')
    await flushPromises()

    expect(listUrls(fetchMock).at(-1)).toBe('/api/recipes')
    expect(wrapper.findAll('.active-filters .chip')).toHaveLength(0)
  })

  it('clears the meal prep flag with "Clear search and filters" (scenario "Clear all resets the switch")', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?q=soup&meal_prep=true')
    expect(wrapper.text()).toContain('No recipes match')

    await wrapper.find('.message button').trigger('click')
    await flushPromises()

    expect(listUrls(fetchMock).at(-1)).toBe('/api/recipes')
  })

  it('keeps the card as it is for a recipe for meal prep (scenario "Cards stay as they are")', async () => {
    stubRecipes([recipe(1, 3, 'Soup', { meal_prep: true, tags: ['main'] })])

    const { wrapper } = await mountOverview('/')

    expect(wrapper.find('.card').text()).not.toContain('Meal prep')
  })

  it('shows "No recipes match" with a button that clears search and filters', async () => {
    const fetchMock = stubRecipes([], 7)

    const { wrapper } = await mountOverview('/?tags=fish&kids=8-10')
    expect(wrapper.text()).toContain('No recipes match')
    expect(wrapper.text()).not.toContain('No recipes yet')

    await wrapper.find('.message button').trigger('click')
    await flushPromises()

    expect(listUrls(fetchMock)).toHaveLength(2)
    expect(listUrls(fetchMock)[1]).toBe('/api/recipes')
  })

  it('shows the previous cards dimmed and "Searching …" while a request runs', async () => {
    let releaseSecond: ((value: unknown) => void) | undefined
    const fetchMock = vi.fn((url: string) => {
      if (url.startsWith('/api/tags')) return Promise.resolve(response(200, []))
      if (url.includes('q=soup')) {
        return new Promise((resolve) => {
          releaseSecond = resolve
        })
      }
      return Promise.resolve(
        response(200, { items: [recipe(1, 3, 'Soup')], total: 1 }),
      )
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.useFakeTimers()

    const { wrapper } = await mountOverview()
    expect(wrapper.findAll('.card')).toHaveLength(1)

    await wrapper.find('.search input').setValue('soup')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(wrapper.find('.result-count').text()).toBe('Searching …')
    expect(wrapper.find('.cards').classes()).toContain('busy')

    releaseSecond?.(response(200, { items: [], total: 1 }))
    await flushPromises()
    expect(wrapper.find('.result-count').text()).toBe('0 of 1 recipes')
  })

  it('lets only the latest answer update the list when an older one arrives late', async () => {
    const pending = new Map<string, (value: unknown) => void>()
    const fetchMock = vi.fn((url: string) => {
      if (url.startsWith('/api/tags')) return Promise.resolve(response(200, []))
      if (!url.includes('q=')) {
        return Promise.resolve(response(200, { items: [recipe(1, 3, 'Soup')], total: 1 }))
      }
      return new Promise((resolve) => {
        pending.set(url, resolve)
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.useFakeTimers()

    const { wrapper } = await mountOverview()
    await wrapper.find('.search input').setValue('so')
    await vi.advanceTimersByTimeAsync(300)
    await wrapper.find('.search input').setValue('soup')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    // The newer request answers first, then the older one.
    pending.get('/api/recipes?q=soup')?.(
      response(200, { items: [recipe(1, 3, 'Soup')], total: 1 }),
    )
    await flushPromises()
    pending.get('/api/recipes?q=so')?.(
      response(200, { items: [recipe(2, 7, 'Other')], total: 1 }),
    )
    await flushPromises()

    expect(wrapper.findAll('.card').map((card) => card.find('.name').text())).toEqual(['Soup'])
  })

  it('aborts the running request when a new one starts', async () => {
    const fetchMock = vi.fn((url: string, _init?: { signal?: AbortSignal }) => {
      if (url.startsWith('/api/tags')) return Promise.resolve(response(200, []))
      if (!url.includes('q=')) {
        return Promise.resolve(response(200, { items: [recipe(1, 3, 'Soup')], total: 1 }))
      }
      return new Promise(() => undefined) as Promise<Response>
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.useFakeTimers()

    const { wrapper } = await mountOverview()
    const firstSignal = fetchMock.mock.calls.find(([url]) =>
      (url as string).startsWith('/api/recipes'),
    )![1]!.signal!

    await wrapper.find('.search input').setValue('soup')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(firstSignal.aborted).toBe(true)
  })
})
describe('RecipeListView photos', () => {
  it('shows the small photo on the card of a recipe with a photo', async () => {
    stubRecipes([recipe(1, 3, 'Soup', { photo: 'tok1' })])

    const { wrapper } = await mountOverview()

    const card = wrapper.find('.card')
    const image = card.find('.banner img.photo')
    expect(image.attributes('src')).toBe('/api/recipes/1/photo?size=small&v=tok1')
    expect(image.attributes('alt')).toBe('')
    expect(image.attributes('loading')).toBe('lazy')
  })

  it('shows a placeholder on the card of a recipe without a photo when one listed recipe has a photo', async () => {
    stubRecipes([
      recipe(1, 3, 'Soup', { photo: 'tok1' }),
      recipe(2, 7, 'Bread'),
    ])

    const { wrapper } = await mountOverview()

    const cards = wrapper.findAll('.card')
    expect(cards[1]!.find('.banner.is-empty .no-photo').exists()).toBe(true)
    expect(cards[1]!.find('.banner img').exists()).toBe(false)
  })

  it('shows no photo area at all when no listed recipe has a photo', async () => {
    stubRecipes([recipe(1, 3, 'Soup'), recipe(2, 7, 'Bread')])

    const { wrapper } = await mountOverview()

    expect(wrapper.find('.banner').exists()).toBe(false)
    expect(wrapper.findAll('.card.banner-card')).toHaveLength(0)
  })

  it('replaces the photo by the placeholder when the image cannot be loaded', async () => {
    stubRecipes([recipe(1, 3, 'Soup', { photo: 'tok1' })])

    const { wrapper } = await mountOverview()
    await wrapper.find('.banner img').trigger('error')

    const banner = wrapper.find('.banner')
    expect(banner.find('img').exists()).toBe(false)
    expect(banner.find('.no-photo').exists()).toBe(true)
  })
})
