/**
 * The picker that adds a recipe to a day (task 7.4, design D9): a PrimeVue
 * dialog with the search rules of the overview, the recipes of the book by
 * name, the days' planned recipes as "Already planned", and its own states.
 */
process.env.TZ = 'Europe/Berlin'

import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import RecipePickerDialog from './RecipePickerDialog.vue'
import { routes } from '../router'

/** A recipe of the API list, as the picker shows it. */
const recipe = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  nr: id,
  name,
  effort: 2,
  time_minutes: 40,
  kids_favorite: 7,
  tags: [],
  ...extra,
})

const curry = recipe(7, 'Curry')
const soup = recipe(2, 'Linsen Suppe', { time_minutes: 35, effort: 1, kids_favorite: 6 })
const spaghetti = recipe(4, 'Spaghetti bolognese', { time_minutes: 45, effort: 2, kids_favorite: 9 })

/** Stubs fetch: recipes by search, everything else empty. */
function stubRecipes(items: unknown[], options: { fail?: boolean } = {}) {
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/recipes' || url.startsWith('/api/recipes?')) {
      if (options.fail) return Promise.reject(new TypeError('Failed to fetch'))
      const query = new URL(url, 'http://x').searchParams.get('q') ?? ''
      const matched = items.filter((item) => (item as { name: string }).name.toLowerCase().includes(query.toLowerCase()))
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ items: matched, total: matched.length }),
      })
    }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function openPicker(options: { planned?: number[]; items?: unknown[]; fail?: boolean } = {}) {
  stubRecipes(options.items ?? [curry, soup, spaghetti], { fail: options.fail })
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/calendar')
  await router.isReady()
  const wrapper = mountWithPrimeVue(RecipePickerDialog, {
    props: {
      visible: true,
      date: '2026-12-24',
      plannedRecipeIds: options.planned ?? [],
    },
    global: { plugins: [router] },
  })
  await flushPromises()
  const dialog = document.querySelector('.p-dialog') as HTMLElement
  return { wrapper, dialog, router }
}

function picks(): HTMLElement[] {
  return [...document.querySelectorAll('.picker .pick')] as HTMLElement[]
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the picker of a day', () => {
  it('names the day, lists the recipes by name and starts in the search field', async () => {
    const { dialog } = await openPicker()

    expect(dialog.querySelector('h2')?.textContent).toBe('Add to Thu 24 Dec')
    expect(picks().map((pick) => pick.textContent?.slice(0, 4))).toEqual(['Curr', 'Lins', 'Spag'])
    // Sorted by name even when the API answers by number.
    expect(picks()[1]!.textContent).toContain('35 min')
    expect(picks()[1]!.textContent).toContain('Easy')
    expect(picks()[1]!.textContent).toContain('Kids 6/10')
    expect(document.activeElement).toBe(dialog.querySelector('input[type="search"]'))
  })

  it('shows the planned recipes of the day as "Already planned" and cannot choose them', async () => {
    await openPicker({ planned: [7, 4] })

    const planned = picks().filter((pick) => pick.hasAttribute('disabled'))
    expect(planned.map((pick) => pick.textContent?.slice(0, 4))).toEqual(['Curr', 'Spag'])
    expect(planned.every((pick) => pick.textContent?.includes('Already planned'))).toBe(true)
  })

  it('emits the chosen recipe', async () => {
    const { wrapper, dialog } = await openPicker()

    picks()[0]!.click()
    await flushPromises()

    expect(wrapper.emitted('added')?.[0]).toEqual([curry])
    expect(dialog).toBeTruthy()
  })

  it('follows the search after the 300 ms delay', async () => {
    vi.useFakeTimers()
    const fetchMock = stubRecipes([curry, soup, spaghetti])
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/calendar')
    await router.isReady()
    mountWithPrimeVue(RecipePickerDialog, {
      props: { visible: true, date: '2026-12-24', plannedRecipeIds: [] },
      global: { plugins: [router] },
    })
    await flushPromises()

    const input = document.querySelector('.picker input[type="search"]') as HTMLInputElement
    input.value = 'suppe'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(300)

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=suppe'))).toBe(true)
    expect(picks().map((pick) => pick.textContent?.slice(0, 5))).toEqual(['Linse'])
  })
})

describe('the picker states', () => {
  it('leads away when the session ended while the recipes load', async () => {
    // Review R2: a 401 is not "no recipes yet"; the picker says so.
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 401 })))
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/calendar')
    await router.isReady()
    const wrapper = mountWithPrimeVue(RecipePickerDialog, {
      props: { visible: true, date: '2026-12-24', plannedRecipeIds: [] },
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(wrapper.emitted('unauthenticated')).toHaveLength(1)
  })

  it('shows the load error when the answer is unexpected', async () => {
    // Review R2: any other failure shows the load error, never the empty hint.
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 418 })))
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/calendar')
    await router.isReady()
    mountWithPrimeVue(RecipePickerDialog, {
      props: { visible: true, date: '2026-12-24', plannedRecipeIds: [] },
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(document.querySelector('.p-dialog')?.textContent).toContain('Recipes could not be loaded.')
    expect(document.querySelector('.p-dialog')?.textContent).not.toContain('There are no recipes yet.')
  })

  it('shows the loading state while the recipes load', async () => {
    stubRecipes([curry])
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/calendar')
    await router.isReady()
    // A fetch that never answers keeps the picker in its loading state.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    mountWithPrimeVue(RecipePickerDialog, {
      props: { visible: true, date: '2026-12-24', plannedRecipeIds: [] },
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(document.querySelector('.picker .skeleton')).toBeTruthy()
  })

  it('offers "Try again" when the recipes cannot be loaded', async () => {
    const { dialog } = await openPicker({ fail: true })

    expect(dialog.textContent).toContain('Recipes could not be loaded.')
    const retry = [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Try again')
    expect(retry).toBeTruthy()
  })

  it('names the search when no recipe matches', async () => {
    vi.useFakeTimers()
    stubRecipes([curry])
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/calendar')
    await router.isReady()
    mountWithPrimeVue(RecipePickerDialog, {
      props: { visible: true, date: '2026-12-24', plannedRecipeIds: [] },
      global: { plugins: [router] },
    })
    await flushPromises()

    const input = document.querySelector('.picker input[type="search"]') as HTMLInputElement
    input.value = 'sushi'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(300)

    expect(document.querySelector('.picker .none')?.textContent).toContain('No recipe matches “sushi”.')
  })

  it('hints at the new recipe when the book is empty', async () => {
    const { dialog } = await openPicker({ items: [] })

    expect(dialog.textContent).toContain('There are no recipes yet.')
    expect(dialog.querySelector('a')?.textContent).toContain('New recipe')
  })
})