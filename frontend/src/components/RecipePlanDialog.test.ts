/**
 * The date dialog of a recipe (recipe-ui spec, design D9): a month view with
 * the planned days marked, the chosen day, the recipes of that day, and the
 * "Plan for ..." button. The tests set the system time to Wednesday,
 * 23 December 2026, and stub the plan API per URL.
 */
process.env.TZ = 'Europe/Berlin'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import RecipePlanDialog from './RecipePlanDialog.vue'
import type { PlannedRecipeEntry } from '../api/plan'

const ok = (body: unknown) => ({ ok: true, status: 200, json: () => Promise.resolve(body) })

function entry(day: string, recipeId: number, name: string): PlannedRecipeEntry {
  return { id: recipeId * 100 + Number(day.slice(-2)), date: day, recipe_id: recipeId, name, time_minutes: 40 }
}

const mounted: VueWrapper[] = []

async function mountDialog(options: {
  plannedDates?: string[]
  dayEntries?: PlannedRecipeEntry[]
  postStatus?: number
} = {}) {
  const { plannedDates = [], dayEntries = [], postStatus = 201 } = options
  const posts: { date: string; recipe_id: number }[] = []
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.startsWith('/api/plan?')) {
      const query = new URL(url, 'http://x').searchParams
      const day = query.get('from')
      return Promise.resolve(ok(dayEntries.filter((item) => item.date === day)))
    }
    if (url === '/api/plan' && init?.method === 'POST') {
      const body = JSON.parse(init.body as string) as { date: string; recipe_id: number }
      posts.push(body)
      return Promise.resolve(
        postStatus === 201 ? ok(entry(body.date, body.recipe_id, 'Curry')) : { ok: false, status: postStatus },
      )
    }
    return Promise.resolve({ ok: false, status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)

  const wrapper = mountWithPrimeVue(RecipePlanDialog, {
    props: { visible: true, recipeId: 7, recipeName: 'Curry', plannedDates },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, posts, fetchMock }
}

/** The day cell of the shown month; other-month cells do not count. */
function dayCell(day: number): HTMLTableCellElement {
  const cell = [...document.querySelectorAll<HTMLTableCellElement>('td.p-datepicker-day-cell')].find(
    (td) => td.getAttribute('aria-label') === String(day) && !td.classList.contains('p-datepicker-other-month'),
  )
  if (cell === undefined) throw new Error(`no day cell for ${day}`)
  return cell
}

/** The day itself: PrimeVue renders it as a span inside the cell. */
const daySpan = (day: number) => dayCell(day).querySelector('span.p-datepicker-day') as HTMLSpanElement
const isSelected = (day: number) => daySpan(day).classList.contains('p-datepicker-day-selected')
const planButton = () => [...document.querySelectorAll<HTMLButtonElement>('.plan-dialog .buttons button')].at(-1) as HTMLButtonElement
const dialog = () => document.querySelector('.plan-dialog') as HTMLElement
const dayInfo = () => dialog().querySelector('.day-info')

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-23T12:00:00Z'))
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the date dialog of a recipe (task 9.3)', () => {
  it('opens on the first free day, marks the planned days and names the recipes of the chosen day', async () => {
    // The recipe is planned for today, so the dialog opens on the 24th.
    await mountDialog({
      plannedDates: ['2026-12-23'],
      dayEntries: [entry('2026-12-24', 99, 'Chicken curry')],
    })

    expect(dialog().querySelector('h2, .p-dialog-header')?.textContent).toContain('Plan “Curry”')

    // The 23rd is today and already planned: a dot and the words for screen readers.
    const todayCell = dayCell(23)
    expect(todayCell.classList.contains('p-datepicker-today')).toBe(true)
    expect(todayCell.querySelector('.dot')).toBeTruthy()
    expect(todayCell.textContent).toContain(', already planned')

    // The 24th is chosen, the button names it.
    expect(isSelected(24)).toBe(true)
    expect(planButton().textContent).toContain('Plan for 24 Dec')

    // The chosen day names the other recipes.
    expect(dayInfo()?.textContent).toContain('Thu 24 Dec:')
    expect(dayInfo()?.textContent).toContain('Chicken curry is planned too.')

    // The keyboard starts on the chosen day (task 10.1).
    expect(document.activeElement).toBe(daySpan(24))
  })

  it('says so and disables the button when the chosen day already has the recipe', async () => {
    const { wrapper } = await mountDialog({
      plannedDates: ['2026-12-26'],
      dayEntries: [entry('2026-12-26', 7, 'Curry')],
    })

    daySpan(26).click()
    await flushPromises()
    await vi.waitUntil(() => dayInfo() !== null)

    expect(dayInfo()?.textContent).toContain('this recipe is already planned')
    expect(planButton().disabled).toBe(true)

    // The suggested day was the 24th (the 26th belongs to the recipe).
    wrapper.unmount()
  })

  it('plans the chosen day, closes and tells the parent', async () => {
    const { wrapper, posts } = await mountDialog({ plannedDates: [] })

    daySpan(25).click()
    await flushPromises()
    await planButton().click()
    await flushPromises()

    expect(posts).toEqual([{ date: '2026-12-25', recipe_id: 7 }])
    expect(wrapper.emitted('planned')).toEqual([['2026-12-25']])
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('stays open with the chosen day and says so when planning fails', async () => {
    const { wrapper, posts } = await mountDialog({ plannedDates: [], postStatus: 500 })

    daySpan(25).click()
    await flushPromises()
    await planButton().click()
    await flushPromises()

    expect(posts).toHaveLength(1)
    expect(wrapper.emitted('update:visible')).toBeUndefined()
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain('Could not plan the recipe.')
    // The chosen day stays chosen.
    expect(isSelected(25)).toBe(true)
  })

  it('shows the error beside the day info when the chosen day has a recipe', async () => {
    // Review R5: the error has its own element, next to the day info. The
    // recipe is planned for today, so the dialog opens on the 24th, which
    // carries another recipe.
    await mountDialog({
      plannedDates: ['2026-12-23'],
      dayEntries: [entry('2026-12-24', 99, 'Chicken curry')],
      postStatus: 500,
    })

    await planButton().click()
    await flushPromises()

    expect(dayInfo()?.textContent).toContain('Chicken curry is planned too.')
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain('Could not plan the recipe.')
  })

  it('clears the error when another day is chosen', async () => {
    await mountDialog({
      plannedDates: ['2026-12-23'],
      dayEntries: [entry('2026-12-24', 99, 'Chicken curry')],
      postStatus: 500,
    })
    await planButton().click()
    await flushPromises()
    expect(dialog().querySelector('[role="alert"]')).toBeTruthy()

    daySpan(25).click()
    await flushPromises()

    expect(dialog().querySelector('[role="alert"]')).toBe(null)
  })

  it('starts the month view on Monday', async () => {
    // Review R10: the mockups and the calendar start on Monday.
    await mountDialog({})

    const weekdays = [...document.querySelectorAll('.plan-dialog .p-datepicker-weekday')].map(
      (element) => element.textContent,
    )
    expect(weekdays[0]).toBe('Mo')
  })

  it('hides the day info when the day has no other recipes', async () => {
    await mountDialog({ plannedDates: [], dayEntries: [] })
    expect(dayInfo()).toBe(null)
    expect(planButton().disabled).toBe(false)
  })

  it('leads away when the session ended while planning', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) =>
        url === '/api/plan' && init?.method === 'POST'
          ? Promise.resolve({ ok: false, status: 401 })
          : Promise.resolve(ok([])),
      ),
    )
    const wrapper = mountWithPrimeVue(RecipePlanDialog, {
      props: { visible: true, recipeId: 7, recipeName: 'Curry', plannedDates: [] },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()

    await planButton().click()
    await flushPromises()

    expect(wrapper.emitted('unauthenticated')).toHaveLength(1)
    expect(wrapper.emitted('planned')).toBeUndefined()
  })

  it('keeps the dialog usable when the day info cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) =>
        url === '/api/plan' && init?.method === 'POST'
          ? Promise.resolve(ok(entry('2026-12-23', 7, 'Curry')))
          : Promise.resolve({ ok: false, status: 500 }),
      ),
    )
    const wrapper = mountWithPrimeVue(RecipePlanDialog, {
      props: { visible: true, recipeId: 7, recipeName: 'Curry', plannedDates: [] },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()

    expect(dayInfo()).toBe(null)
    await planButton().click()
    await flushPromises()
    expect(wrapper.emitted('planned')).toEqual([['2026-12-23']])
  })
})