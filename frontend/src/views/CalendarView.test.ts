/**
 * The week calendar view (calendar-ui spec, design D5–D8). The tests set the
 * system time to Wednesday, 23 December 2026, and stub the plan API per URL.
 */
process.env.TZ = 'Europe/Berlin'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ConfirmDialog from 'primevue/confirmdialog'
import ToastEventBus from 'primevue/toasteventbus'
import type { VueWrapper } from '@vue/test-utils'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import CalendarView, { resetRememberedCalendarVisit } from './CalendarView.vue'
import { routes } from '../router'
import type { PlannedRecipeEntry } from '../api/plan'

/** The view plus the confirm dialog of App.vue, as in the running app. */
const Host = {
  components: { CalendarView, ConfirmDialog },
  template: '<CalendarView /><ConfirmDialog />',
}

let nextEntryId = 1
function entry(day: string, recipeId: number | null, name: string, time: number | null = 40): PlannedRecipeEntry {
  return { id: nextEntryId++, date: day, recipe_id: recipeId, name, time_minutes: time }
}

const recipeItem = (id: number, name: string) => ({
  id,
  nr: id,
  name,
  effort: 2,
  time_minutes: 40,
  kids_favorite: 7,
  tags: [],
})

const ok = (body: unknown) => ({ ok: true, status: 200, json: () => Promise.resolve(body) })

/**
 * A stateful plan API: `entries` is what a week holds; POST stores, DELETE
 * removes. Only the given weeks answer; every other plan URL answers empty.
 */
function stubPlan(entries: PlannedRecipeEntry[], recipes: unknown[] = []) {
  const calls: string[] = []
  const store = [...entries]
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${url}`)
    if (url.startsWith('/api/plan?')) {
      const params = new URL(url, 'http://x').searchParams
      const from = params.get('from')!
      const to = params.get('to')!
      return Promise.resolve(ok(store.filter((item) => item.date >= from && item.date <= to)))
    }
    if (url === '/api/plan' && method === 'POST') {
      const body = JSON.parse(init!.body as string) as { date: string; recipe_id: number }
      const known = recipes.find((recipe) => (recipe as { id: number }).id === body.recipe_id) as
        | { id: number; name: string; time_minutes: number | null }
        | undefined
      const stored = entry(body.date, body.recipe_id, known?.name ?? 'x', known?.time_minutes ?? 40)
      store.push(stored)
      return Promise.resolve(ok(stored))
    }
    if (url.startsWith('/api/plan/') && method === 'DELETE') {
      const id = Number(url.slice('/api/plan/'.length))
      const index = store.findIndex((item) => item.id === id)
      if (index >= 0) store.splice(index, 1)
      return Promise.resolve({ ok: true, status: 204 })
    }
    if (url === '/api/recipes' || url.startsWith('/api/recipes?')) {
      const query = new URL(url, 'http://x').searchParams.get('q') ?? ''
      const matched = recipes.filter((recipe) =>
        (recipe as { name: string }).name.toLowerCase().includes(query.toLowerCase()),
      )
      return Promise.resolve(ok({ items: matched, total: matched.length }))
    }
    return Promise.resolve({ ok: false, status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { calls, store, fetchMock }
}

const mounted: VueWrapper[] = []

async function mountCalendar(path = '/calendar'): Promise<{ wrapper: VueWrapper; router: Router }> {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const wrapper = mountWithPrimeVue(Host, { global: { plugins: [router] } })
  await flushPromises()
  viewRoot = wrapper.element as HTMLElement
  mounted.push(wrapper)
  return { wrapper, router }
}

// Vue Test Utils keeps the mount root out of the document; only teleported
// dialogs and toasts live in body. The helpers look in both places.
let viewRoot: HTMLElement | null = null

function viewText(): string {
  return `${viewRoot?.textContent ?? ''}${document.body.textContent}`
}

function dayElements(): HTMLElement[] {
  return [...(viewRoot?.querySelectorAll('.week .day') ?? [])] as HTMLElement[]
}

function findButton(root: ParentNode, text: string): HTMLButtonElement {
  const button = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)
  if (!button) throw new Error(`no button "${text}"`)
  return button as HTMLButtonElement
}

function clickAddOfDay(index: number) {
  ;(dayElements()[index]!.querySelector('button.add') as HTMLButtonElement).click()
}

let toastListener: ((event: unknown) => void) | undefined
const toasts: Array<Record<string, any>> = []

beforeEach(() => {
  nextEntryId = 1
  resetRememberedCalendarVisit()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-23T12:00:00Z'))
})

afterEach(() => {
  // Every mounted view listens for visibilitychange; unmount them all so no
  // later dispatch reaches an earlier test's view.
  while (mounted.length > 0) mounted.pop()!.unmount()
  viewRoot = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  if (toastListener !== undefined) ToastEventBus.off('add', toastListener)
  toastListener = undefined
  toasts.length = 0
  document.body.innerHTML = ''
})

/** Collects the messages the view sends to the toast service. */
function watchToasts() {
  toastListener = (event: unknown) => toasts.push(event as Record<string, any>)
  ToastEventBus.on('add', toastListener)
}

describe('the calendar shows one week (task 7.1)', () => {
  it('opens with the current week, its entries and marks today', async () => {
    stubPlan([entry('2026-12-23', 1, 'Spaghetti bolognese', 45)])

    const { wrapper } = await mountCalendar()

    expect(wrapper.get('.week-bar h2').text()).toBe('21 – 27 Dec 2026')
    expect(dayElements()).toHaveLength(7)
    expect(dayElements()[0]!.textContent).toContain('Mon')
    expect(dayElements()[0]!.textContent).toContain('21 Dec')
    const today = dayElements().filter((day) => day.classList.contains('today'))
    expect(today).toHaveLength(1)
    expect(today[0]!.textContent).toContain('Today')
    expect(today[0]!.getAttribute('aria-current')).toBe('date')
    expect(viewText()).toContain('Spaghetti bolognese')
  })

  it('pages over New Year with the next week button', async () => {
    stubPlan([])

    const { wrapper, router } = await mountCalendar()

    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query.week).toBe('2026-12-28')
    expect(wrapper.get('.week-bar h2').text()).toBe('28 Dec – 3 Jan 2027')
    expect(dayElements()[4]!.textContent).toContain('1 Jan')
  })

  it('"Today" leads back to the current week', async () => {
    stubPlan([])

    const { wrapper, router } = await mountCalendar('/calendar?week=2026-12-07')
    expect(wrapper.get('.week-bar h2').text()).toBe('7 – 13 Dec 2026')

    findButton(wrapper.element as ParentNode, 'Today').click()
    await flushPromises()

    expect(router.currentRoute.value.query.week).toBe('2026-12-21')
    expect(wrapper.get('.week-bar h2').text()).toBe('21 – 27 Dec 2026')
  })

  it('shows the week of the address', async () => {
    stubPlan([])

    const { wrapper } = await mountCalendar('/calendar?week=2026-12-10')

    expect(wrapper.get('.week-bar h2').text()).toBe('7 – 13 Dec 2026')
  })

  it('shows the current week for an invalid week in the address', async () => {
    stubPlan([])

    const { wrapper } = await mountCalendar('/calendar?week=abc')

    expect(wrapper.get('.week-bar h2').text()).toBe('21 – 27 Dec 2026')
  })
})

describe('entries lead to their recipe (task 7.2)', () => {
  it('opens the recipe with the week in the link', async () => {
    stubPlan([entry('2026-12-21', 5, 'Lasagne', 120)])

    const { wrapper, router } = await mountCalendar()

    const link = wrapper.get('.meal a.open')
    expect(link.text()).toContain('Lasagne')
    expect(link.text()).toContain('120 min')
    expect(link.attributes('href')).toBe('/recipes/5?week=2026-12-21')
    await link.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/recipes/5?week=2026-12-21')
  })

  it('shows a deleted recipe as text without a link', async () => {
    stubPlan([entry('2026-12-22', null, 'Pumpkin risotto', null)])

    const { wrapper } = await mountCalendar()

    const meal = wrapper.get('.meal')
    expect(meal.classes()).toContain('gone')
    expect(meal.find('a').exists()).toBe(false)
    expect(meal.text()).toContain('Pumpkin risotto')
    expect(meal.text()).toContain('Recipe deleted')
  })
})

describe('loading, errors and changes by others (task 7.3)', () => {
  it('disables "Add" while the week is loading', async () => {
    let answer: (items: PlannedRecipeEntry[]) => void = () => undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: { method?: string }) => {
        if ((init?.method ?? 'GET') === 'GET' && _url.startsWith('/api/plan?')) {
          return new Promise((resolve) => {
            answer = (items) =>
              resolve({ ok: true, status: 200, json: () => Promise.resolve(items) } as never)
          })
        }
        return Promise.resolve({ ok: false, status: 404 })
      }),
    )

    await mountCalendar()

    const addButtons = [...(viewRoot?.querySelectorAll('button.add') ?? [])] as HTMLButtonElement[]
    expect(addButtons).toHaveLength(7)
    expect(addButtons.every((button) => button.disabled)).toBe(true)

    answer([])
    await flushPromises()

    expect([...(viewRoot?.querySelectorAll('button.add') ?? [])].every((button) => !(button as HTMLButtonElement).disabled)).toBe(true)
  })

  it('shows the error and loads the week with "Try again"', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))

    const { wrapper } = await mountCalendar()
    expect(viewText()).toContain('Calendar could not be loaded')

    stubPlan([entry('2026-12-25', 2, 'Curry')])
    findButton(wrapper.element as ParentNode, 'Try again').click()
    await flushPromises()

    expect(viewText()).not.toContain('Calendar could not be loaded')
    expect(dayElements()).toHaveLength(7)
    expect(viewText()).toContain('Curry')
  })

  it('keeps the answer of the week shown last when an older answer arrives late', async () => {
    const pending: Array<(body: unknown) => void> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise((resolve) => { pending.push(resolve as (body: unknown) => void) })),
    )

    const { wrapper } = await mountCalendar()
    // Page to the next week and to the week after; three requests are open.
    const next = wrapper.get('button[aria-label="Next week"]')
    await next.trigger('click')
    await flushPromises()
    await next.trigger('click')
    await flushPromises()
    expect(pending).toHaveLength(3)

    const answerWith = (items: PlannedRecipeEntry[]) => ({
      ok: true,
      status: 200,
      json: () => Promise.resolve(items),
    })
    // The answers arrive out of order; only the week shown last may count.
    pending[2]!(answerWith([entry('2027-01-04', 1, 'Shown last')]))
    await flushPromises()
    pending[1]!(answerWith([entry('2026-12-28', 2, 'Late middle')]))
    await flushPromises()
    pending[0]!(answerWith([entry('2026-12-21', 3, 'Late first')]))
    await flushPromises()

    expect(wrapper.get('.week-bar h2').text()).toBe('4 – 10 Jan 2027')
    expect(viewText()).toContain('Shown last')
    expect(viewText()).not.toContain('Late middle')
    expect(viewText()).not.toContain('Late first')
  })

  it('loads the week again when the page becomes visible', async () => {
    // Review R14: the check proves the scenario, not only the request: the
    // new recipe shows and the new today is marked (spec: "Page becomes
    // visible again").
    const { calls, store } = stubPlan([])
    await mountCalendar()
    const before = calls.filter((call) => call.startsWith('GET /api/plan?')).length

    // Another person adds a recipe while the calendar is in the background,
    // and the day moves on to Thursday, the 24th.
    store.push(entry('2026-12-25', 2, 'Curry'))
    vi.setSystemTime(new Date('2026-12-24T12:00:00Z'))

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()

    expect(calls.filter((call) => call.startsWith('GET /api/plan?')).length).toBe(before + 1)
    expect(viewText()).toContain('Curry')
    const today = dayElements().filter((day) => day.classList.contains('today'))
    expect(today).toHaveLength(1)
    expect(today[0]!.textContent).toContain('24 Dec')
  })

  it('shows a skeleton per day while the week has no data yet', async () => {
    // Review R3: a week without data shows the loading state, not an empty week.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))

    await mountCalendar()

    expect(viewRoot?.querySelector('.week')?.getAttribute('aria-busy')).toBe('true')
    expect(viewRoot?.querySelectorAll('.day .skeleton')).toHaveLength(7)
  })

  it('keeps the entries of the week while the same week loads again', async () => {
    // Review R3: a reload of the same week keeps its entries, no skeleton.
    const curry = entry('2026-12-23', 1, 'Curry')
    let answer: ((items: PlannedRecipeEntry[]) => void) | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: { method?: string }) => {
        if ((init?.method ?? 'GET') === 'GET' && url.startsWith('/api/plan?')) {
          return new Promise((resolve) => {
            answer = (items) =>
              resolve({ ok: true, status: 200, json: () => Promise.resolve(items) } as never)
          })
        }
        return Promise.resolve({ ok: false, status: 404 })
      }),
    )

    await mountCalendar()
    answer!([curry])
    await flushPromises()
    expect(viewText()).toContain('Curry')

    // The page becomes visible again: the same week loads again.
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()

    expect(viewText()).toContain('Curry')
    expect(viewRoot?.querySelectorAll('.day .skeleton')).toHaveLength(0)
    // The week has data, so it is not busy (review R3).
    expect(viewRoot?.querySelector('.week')?.getAttribute('aria-busy')).toBe('false')
  })

  it('logs a failing placement and keeps the week, never blaming the backend', async () => {
    // Review R13: an error in afterLoad() is logged, not shown as an
    // unreachable backend.
    const scrollIntoView = vi.fn(() => {
      throw new Error('placement broke')
    })
    Element.prototype.scrollIntoView = scrollIntoView
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ bottom: 2000 } as DOMRect)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    stubPlan([entry('2026-12-23', 1, 'Curry')])

    await mountCalendar()

    expect(viewText()).toContain('Curry')
    expect(viewText()).not.toContain('Calendar could not be loaded')
    expect(consoleError).toHaveBeenCalled()
    Element.prototype.scrollIntoView = () => undefined
  })

  it('sends the user to the login page when the session has ended', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 401 })))

    const { router } = await mountCalendar('/calendar?week=2026-12-07')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/calendar?week=2026-12-07')
    expect(router.currentRoute.value.query.expired).toBe('1')
  })

  it('sends the user to the login page when the picker answers 401', async () => {
    // Review R2 and the scenario "Session has ended": any calendar request.
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.startsWith('/api/plan?')) return Promise.resolve(ok([]))
        return Promise.resolve({ ok: false, status: 401 })
      }),
    )

    const { router } = await mountCalendar()
    clickAddOfDay(3)
    await flushPromises()

    // Outside a RouterView the view stays mounted, so the check is the
    // redirect, not the dialog text.
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/calendar')
  })
})

describe('recipes are added to a day (task 7.4)', () => {
  it('adds the chosen recipe to the day, closes the picker and tells screen readers', async () => {
    const curry = entry('2026-12-24', 7, 'Curry')
    stubPlan([curry], [recipeItem(7, 'Curry'), recipeItem(2, 'Linsen Suppe')])

    const { wrapper } = await mountCalendar()
    clickAddOfDay(3) // Thursday, 24 December
    await flushPromises()

    const dialog = document.querySelector('.p-dialog') as HTMLElement
    expect(dialog.textContent).toContain('Add to Thu 24 Dec')
    const curryPick = [...dialog.querySelectorAll('.pick')].find((pick) => pick.textContent?.includes('Curry'))
    expect(curryPick?.hasAttribute('disabled')).toBe(true)
    expect(curryPick?.textContent).toContain('Already planned')

    const soupPick = [...dialog.querySelectorAll<HTMLButtonElement>('.pick')].find(
      (pick) => pick.textContent?.includes('Linsen Suppe'),
    )
    soupPick!.click()
    await flushPromises()

    expect(document.querySelector('.p-dialog')).toBeFalsy()
    const thursday = dayElements()[3]!
    expect(thursday.textContent).toContain('Curry')
    expect(thursday.textContent).toContain('Linsen Suppe')
    expect(viewText()).toContain('“Linsen Suppe” planned for Thu 24 Dec.')
    expect(wrapper.exists()).toBe(true)
  })

  it('keeps the day and offers "Try again" when adding fails', async () => {
    const curry = entry('2026-12-24', 7, 'Curry')
    const { fetchMock } = stubPlan([curry], [recipeItem(2, 'Linsen Suppe')])
    watchToasts()
    const { wrapper } = await mountCalendar()
    clickAddOfDay(3)
    await flushPromises()

    fetchMock.mockImplementation((url: string, init?: { method?: string }) => {
      if (url === '/api/plan' && (init?.method ?? 'GET') === 'POST') {
        return Promise.resolve({ ok: false, status: 500 })
      }
      return Promise.resolve(ok([]))
    })
    const dialog = document.querySelector('.p-dialog') as HTMLElement
    ;([...dialog.querySelectorAll('.pick')][0] as HTMLElement).click()
    await flushPromises()

    expect(document.querySelector('.p-dialog')).toBeFalsy()
    expect(toasts.some((toast) => toast.summary === 'Could not add “Linsen Suppe”.' && toast.action)).toBe(true)
    expect(dayElements()[3]!.textContent).toContain('Curry')
    expect(dayElements()[3]!.textContent).not.toContain('Linsen Suppe')
    expect(wrapper.exists()).toBe(true)
  })
})

describe('recipes are removed with undo (task 7.5)', () => {
  it('removes at once, offers "Undo" and puts the recipe back', async () => {
    const curry = entry('2026-12-26', 7, 'Curry')
    const { calls } = stubPlan([curry], [recipeItem(7, 'Curry')])
    watchToasts()
    await mountCalendar()

    const remove = dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement
    expect(remove.getAttribute('aria-label')).toBe('Remove Curry from Saturday 26 Dec')
    remove.click()
    await flushPromises()

    expect(calls).toContain('DELETE /api/plan/1')
    expect(dayElements()[5]!.textContent).not.toContain('Curry')
    const undoToast = toasts.find((toast) => toast.summary === '“Curry” removed from Sat 26 Dec.')
    expect(undoToast?.action).toBeTruthy()

    // "Undo" adds the recipe to the day again.
    ;(undoToast!.action as { callback: () => void }).callback()
    await flushPromises()

    expect(calls.some((call) => call === 'POST /api/plan')).toBe(true)
    expect(dayElements()[5]!.textContent).toContain('Curry')
  })

  it('shows the stored week and "Try again" when removing fails', async () => {
    const curry = entry('2026-12-26', 7, 'Curry')
    const { fetchMock } = stubPlan([curry])
    watchToasts()
    await mountCalendar()

    fetchMock.mockImplementation((_url: string, init?: { method?: string }) => {
      if ((init?.method ?? 'GET') === 'DELETE') return Promise.resolve({ ok: false, status: 500 })
      return Promise.resolve(ok([curry]))
    })
    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()

    expect(dayElements()[5]!.textContent).toContain('Curry')
    const toast = toasts.find((item) => item.summary === 'Could not remove “Curry” from Sat 26 Dec.')
    expect(toast?.action).toBeTruthy()
    // The retry removes again.
    ;(toast!.action as { callback: () => void }).callback()
    await flushPromises()
    const deletes = fetchMock.mock.calls.filter(
      ([, init]) => (init as { method?: string } | undefined)?.method === 'DELETE',
    )
    expect(deletes).toHaveLength(2)
  })

  it('says the failure when undo fails and the recipe stays removed', async () => {
    const curry = entry('2026-12-26', 7, 'Curry')
    const { fetchMock } = stubPlan([curry])
    watchToasts()
    await mountCalendar()

    fetchMock.mockImplementation((_url: string, init?: { method?: string }) => {
      const method = init?.method ?? 'GET'
      if (method === 'POST') return Promise.resolve({ ok: false, status: 500 })
      if (method === 'DELETE') return Promise.resolve({ ok: true, status: 204 })
      return Promise.resolve(ok([]))
    })
    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()
    const undoToast = toasts.find((toast) => toast.summary === '“Curry” removed from Sat 26 Dec.')
    ;(undoToast!.action as { callback: () => void }).callback()
    await flushPromises()

    expect(toasts.some((toast) => toast.summary === 'Could not add “Curry” to Sat 26 Dec again.' && toast.action)).toBe(true)
    expect(dayElements()[5]!.textContent).not.toContain('Curry')
  })

  it('lets an entry that another person removed disappear without an error', async () => {
    const curry = entry('2026-12-26', 7, 'Curry')
    const { fetchMock } = stubPlan([curry])
    watchToasts()
    await mountCalendar()

    fetchMock.mockImplementation((_url: string, init?: { method?: string }) => {
      if ((init?.method ?? 'GET') === 'DELETE') return Promise.resolve({ ok: false, status: 404 })
      return Promise.resolve(ok([]))
    })
    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()

    expect(dayElements()[5]!.textContent).not.toContain('Curry')
    expect(toasts.filter((toast) => toast.severity === 'error')).toHaveLength(0)
  })

  it('takes the entry out before the server answers', async () => {
    // Review R7 / design D8: the entry disappears at once, not after the answer.
    const curry = entry('2026-12-26', 7, 'Curry')
    const { fetchMock } = stubPlan([curry])
    let releaseDelete: ((value: unknown) => void) | undefined
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method === 'DELETE') {
        return new Promise((resolve) => {
          releaseDelete = () => resolve({ ok: true, status: 204 })
        })
      }
      return Promise.resolve(ok(method === 'GET' && url.startsWith('/api/plan?') ? [curry] : []))
    })
    watchToasts()
    await mountCalendar()

    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()

    // The DELETE has not answered, but the entry is already gone.
    expect(dayElements()[5]!.textContent).not.toContain('Curry')
    releaseDelete?.(undefined)
    await flushPromises()
  })

  it('voids a week request that is still running when an entry is removed', async () => {
    // Review R7: an older week answer must not bring the removed entry back.
    const curry = entry('2026-12-26', 7, 'Curry')
    let aborted = false
    const pending: Array<(items: PlannedRecipeEntry[]) => void> = []
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        if (method === 'DELETE') return Promise.resolve({ ok: true, status: 204 })
        return new Promise((resolve, reject) => {
          pending.push((items) =>
            resolve({ ok: true, status: 200, json: () => Promise.resolve(items) } as never),
          )
          init?.signal?.addEventListener('abort', () => {
            aborted = true
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
          })
        })
      }),
    )
    watchToasts()
    await mountCalendar()
    pending[0]!([curry])
    await flushPromises()
    expect(viewText()).toContain('Curry')

    // A week request is running when the entry is removed.
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(pending).toHaveLength(2)
    aborted = false // the new load aborted the older request already

    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()

    // The removal aborts the running week request itself.
    expect(aborted).toBe(true)
    expect(dayElements()[5]!.textContent).not.toContain('Curry')
  })

  it('stops loading when the view is gone, but "Undo" still adds the recipe', async () => {
    // Review R8: the unmounted view loads nothing and scrolls nowhere.
    const curry = entry('2026-12-26', 7, 'Curry')
    const { calls } = stubPlan([curry], [recipeItem(7, 'Curry')])
    watchToasts()
    const { wrapper } = await mountCalendar()

    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()
    const undo = toasts.find(
      (toast) => toast.summary === '“Curry” removed from Sat 26 Dec.',
    )!.action as { callback: () => void }

    // The user opened a recipe: the calendar view is gone.
    wrapper.unmount()
    const loadsBefore = calls.filter((call) => call.startsWith('GET /api/plan?')).length

    undo.callback() // "Undo" in the toast of another page
    await flushPromises()

    expect(calls).toContain('POST /api/plan') // the undo itself works
    expect(calls.filter((call) => call.startsWith('GET /api/plan?')).length).toBe(loadsBefore)
  })

  it('does not lead to the login page after the view is gone', async () => {
    // Review R8: a late 401 must not redirect from another page.
    const curry = entry('2026-12-26', 7, 'Curry')
    const { fetchMock } = stubPlan([curry])
    watchToasts()
    const { wrapper, router } = await mountCalendar()

    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()
    const undo = toasts.find(
      (toast) => toast.summary === '“Curry” removed from Sat 26 Dec.',
    )!.action as { callback: () => void }

    // Outside a RouterView the memory router resets to "/" on unmount, so
    // the check is that no redirect leaves for the login page.
    const replace = vi.spyOn(router, 'replace')
    wrapper.unmount()
    fetchMock.mockImplementation(() => Promise.resolve({ ok: false, status: 401 }))

    undo.callback()
    await flushPromises()

    expect(replace).not.toHaveBeenCalled()
  })

  it('asks before removing an entry of a deleted recipe and offers no undo', async () => {
    const gone = entry('2026-12-26', null, 'Pumpkin risotto', null)
    stubPlan([gone])
    watchToasts()
    await mountCalendar()

    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()

    expect(document.body.textContent).toContain('cannot be undone')
    const keep = [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) =>
      b.textContent?.includes('Keep'),
    )
    expect(keep).toBeTruthy()

    keep!.click()
    await flushPromises()
    expect(dayElements()[5]!.textContent).toContain('Pumpkin risotto')

    ;(dayElements()[5]!.querySelector('button.remove') as HTMLButtonElement).click()
    await flushPromises()
    const remove = [...document.querySelectorAll('.p-dialog button')].find((b) => b.textContent?.includes('Remove'))
    ;(remove as HTMLButtonElement).click()
    await flushPromises()

    expect(dayElements()[5]!.textContent).not.toContain('Pumpkin risotto')
    expect(toasts.filter((toast) => toast.action !== undefined)).toHaveLength(0)
  })
})

describe('the calendar opens at the right place (task 7.6)', () => {
  it('scrolls to today when today is below the first screen', async () => {
    const scrollIntoView = vi.fn(() => undefined)
    Element.prototype.scrollIntoView = scrollIntoView
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ bottom: 2000 } as DOMRect)
    stubPlan([])

    await mountCalendar()

    expect(scrollIntoView).toHaveBeenCalled()
  })

  it('stays at the top when today is fully visible', async () => {
    const scrollIntoView = vi.fn(() => undefined)
    Element.prototype.scrollIntoView = scrollIntoView
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ bottom: 300 } as DOMRect)
    stubPlan([])

    await mountCalendar()

    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('restores the scroll position when coming back from a recipe, also without a week in the address', async () => {
    const scrollTo = vi.fn(() => undefined)
    vi.stubGlobal('scrollTo', scrollTo)
    const scrollIntoView = vi.fn(() => undefined)
    Element.prototype.scrollIntoView = scrollIntoView
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ bottom: 2000 } as DOMRect)
    Object.defineProperty(window, 'scrollY', { value: 320, configurable: true })
    stubPlan([entry('2026-12-23', 5, 'Lasagne', 45)])

    // The user is in the current week, opens a recipe and comes back with the
    // browser: the address is the plain /calendar, without a week.
    const first = await mountCalendar()
    await first.wrapper.get('.meal a.open').trigger('click')
    await flushPromises()
    first.wrapper.unmount()
    scrollIntoView.mockClear() // the first mount may have scrolled to today

    await mountCalendar('/calendar')

    expect(scrollTo).toHaveBeenCalledWith(0, 320)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('keeps the position when the week loads again after an add and a visible page', async () => {
    // Review R1: the page is positioned once when the week opens and on
    // "Today"; reloads keep the position.
    const curry = entry('2026-12-21', 5, 'Lasagne', 45)
    stubPlan([curry], [recipeItem(2, 'Linsen Suppe')])
    const scrollIntoView = vi.fn(() => undefined)
    Element.prototype.scrollIntoView = scrollIntoView
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ bottom: 2000 } as DOMRect)

    const { wrapper } = await mountCalendar()
    expect(scrollIntoView).toHaveBeenCalled() // the first load positions the page
    scrollIntoView.mockClear()

    // Add on Monday: the reload must not jump to today.
    clickAddOfDay(0)
    await flushPromises()
    const dialog = document.querySelector('.p-dialog') as HTMLElement
    const pick = [...dialog.querySelectorAll<HTMLButtonElement>('.pick')].find((button) =>
      button.textContent?.includes('Linsen Suppe'),
    )
    pick!.click()
    await flushPromises()
    expect(viewText()).toContain('Linsen Suppe')
    expect(scrollIntoView).not.toHaveBeenCalled()

    // The page becomes visible again: still no jump.
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(scrollIntoView).not.toHaveBeenCalled()

    // "Today" positions the page again.
    findButton(wrapper.element as ParentNode, 'Today').click()
    await flushPromises()
    expect(scrollIntoView).toHaveBeenCalled()
  })

  it('scrolls to today, not to an old position, when the remembered week is another one', async () => {
    const scrollTo = vi.fn(() => undefined)
    vi.stubGlobal('scrollTo', scrollTo)
    const scrollIntoView = vi.fn(() => undefined)
    Element.prototype.scrollIntoView = scrollIntoView
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ bottom: 2000 } as DOMRect)
    Object.defineProperty(window, 'scrollY', { value: 320, configurable: true })
    stubPlan([entry('2026-12-09', 5, 'Lasagne', 45)])

    // The user opens a recipe from a past week and comes back to the current
    // week: the remembered position belongs to another week.
    const past = await mountCalendar('/calendar?week=2026-12-07')
    await past.wrapper.get('.meal a.open').trigger('click')
    await flushPromises()
    past.wrapper.unmount()

    stubPlan([])
    await mountCalendar('/calendar')

    expect(scrollTo).not.toHaveBeenCalled()
    expect(scrollIntoView).toHaveBeenCalled()
  })
})