import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type DOMWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import RecipeListView from './RecipeListView.vue'
import { routes } from '../router'

function stubFetch(response: Partial<Response> | Error) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response as Response),
    ),
  )
}

function stubRecipes(recipes: unknown[]) {
  stubFetch({ ok: true, status: 200, json: () => Promise.resolve(recipes) })
}

async function mountOverview() {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/')
  await router.isReady()
  const wrapper = mountWithPrimeVue(RecipeListView, { global: { plugins: [router] } })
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

/** Maps the tile label to the tile value of a card, e.g. { Time: '45 min', ... }. */
function tiles(card: DOMWrapper<Element>): Record<string, string> {
  return Object.fromEntries(
    card.findAll('.stat').map((stat) => [stat.find('.label').text(), stat.find('.value').text()]),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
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
    stubFetch(new TypeError('Failed to fetch'))

    const { wrapper } = await mountOverview()

    expect(wrapper.text()).toContain('backend is not reachable')
    expect(wrapper.text()).not.toContain('No recipes yet')
  })

  it('shows a "Try again" button on the backend-unreachable hint', async () => {
    stubFetch(new TypeError('Failed to fetch'))

    const { wrapper } = await mountOverview()

    expect(wrapper.find('button').text()).toBe('Try again')
  })

  it('requests the list again and shows the card when "Try again" is clicked', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve([recipe(1, 3, 'Soup')]),
      })
    vi.stubGlobal('fetch', fetchMock)

    const { wrapper } = await mountOverview()
    expect(wrapper.text()).toContain('backend is not reachable')

    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('backend is not reachable')
    expect(wrapper.find('.card').text()).toContain('Soup')
  })
})