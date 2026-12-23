import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import FilterPanel from './FilterPanel.vue'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import type { Filters } from '../recipeFilter'

const empty: Filters = { q: '', tags: [], time: null, effort: null, kids: null }

/** Eight tags: the first six are the quick picks, "spicy" and "snack" are rare. */
const eightTags = [
  { name: 'main', recipes: 4 },
  { name: 'pasta', recipes: 3 },
  { name: 'vegetarian', recipes: 2 },
  { name: 'breakfast', recipes: 2 },
  { name: 'fish', recipes: 1 },
  { name: 'soup', recipes: 1 },
  { name: 'spicy', recipes: 1 },
  { name: 'snack', recipes: 1 },
]

function drawer(): HTMLElement {
  const element = document.querySelector('.p-drawer')
  if (element === null) throw new Error('the filter panel is not open')
  return element as HTMLElement
}

function options(): Element[] {
  return [...document.querySelectorAll('.p-drawer .opt')]
}

function sliders(): Element[] {
  return [...document.querySelectorAll('.p-drawer [role="slider"]')]
}

function overlayOptions(): Element[] {
  return [...document.querySelectorAll('.p-autocomplete-overlay [role="option"]')]
}

async function mountPanel(props: Partial<{ filters: Filters; tags: { name: string; recipes: number }[]; resultCount: number }> = {}) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: false,
      media: '',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  )
  const wrapper = mountWithPrimeVue(FilterPanel, {
    props: {
      visible: true,
      filters: props.filters ?? empty,
      tags: props.tags ?? eightTags,
      resultCount: props.resultCount ?? 3,
    },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('FilterPanel', () => {
  it('shows the six most used tags as toggle buttons with their counts', async () => {
    await mountPanel()

    const buttons = options()
    expect(buttons).toHaveLength(6)
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      'main 4',
      'pasta 3',
      'vegetarian 2',
      'breakfast 2',
      'fish 1',
      'soup 1',
    ])
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false')
  })

  it('marks a chosen quick pick and emits the tag on click', async () => {
    const wrapper = await mountPanel({ filters: { ...empty, tags: ['main'] } })

    const main = options()[0]!
    expect(main.getAttribute('aria-pressed')).toBe('true')

    // Click "main" again to remove it.
    main.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, tags: [] })
  })

  it('adds a quick pick on click', async () => {
    const wrapper = await mountPanel()

    options()[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, tags: ['pasta'] })
  })

  it('suggests only tags outside "Most used" in "Other tags" and adds them as a chip', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel()

    const input = document.querySelector('#tag-search') as HTMLInputElement
    input.value = 'sp'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)

    const suggested = overlayOptions()
    expect(suggested.map((option) => option.textContent)).toEqual(['spicy1'])
    // Never a tag from "Most used".
    for (const quick of ['main', 'pasta', 'vegetarian', 'breakfast', 'fish', 'soup']) {
      expect(suggested.some((option) => option.textContent?.includes(quick))).toBe(false)
    }

    suggested[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()

    // "spicy" appears as a removable chip in the field and the change carries it.
    expect(document.querySelector('.p-drawer .chip')?.textContent).toContain('spicy')
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, tags: ['spicy'] })
    vi.useRealTimers()
  })

  it('reads the time range above the slider and emits the moved thumb', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })

    expect(drawer().querySelector('.slider-value')?.textContent).toBe('15–60 min')
    const handles = sliders()
    expect(handles[0]!.getAttribute('aria-label')).toBe('Time, from')
    expect(handles[0]!.getAttribute('aria-valuetext')).toBe('from 15 min')
    expect(handles[1]!.getAttribute('aria-label')).toBe('Time, to')
    expect(handles[1]!.getAttribute('aria-valuetext')).toBe('to 60 min')

    // One step to the right on the "from" thumb: 15 -> 30, committed after 300 ms.
    handles[0]!.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }))
    await vi.advanceTimersByTimeAsync(300)

    expect(drawer().querySelector('.slider-value')?.textContent).toBe('30–60 min')
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({
      ...empty,
      time: { lo: 30, hi: 60 },
    })
    vi.useRealTimers()
  })

  it('reads an open upper bound as "From 90 min"', async () => {
    await mountPanel({ filters: { ...empty, time: { lo: 90, hi: null } } })

    expect(drawer().querySelector('.slider-value')?.textContent).toBe('From 90 min')
    const handles = sliders()
    expect(handles[1]!.getAttribute('aria-valuetext')).toBe('to 120+ min')
  })

  it('reads the full effort range as "Any effort" and sends no range for it', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, effort: { lo: 1, hi: 2 } } })

    // The effort sliders are the second pair of thumbs.
    const handles = sliders()
    expect(handles[2]!.getAttribute('aria-label')).toBe('Effort, from')
    expect(drawer().querySelectorAll('.slider-value')[1]?.textContent).toBe('Easy – Medium')

    // Move the "to" thumb from Medium to Elaborate: the full range sends no parameter.
    handles[3]!.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }))
    await vi.advanceTimersByTimeAsync(300)

    expect(drawer().querySelectorAll('.slider-value')[1]?.textContent).toBe('Any effort')
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, effort: null })
    vi.useRealTimers()
  })

  it('says that a narrowed range leaves out recipes without a value', async () => {
    await mountPanel()

    expect(drawer().querySelector('.note')?.textContent).toContain(
      'A narrowed range leaves out recipes without a value for it.',
    )
  })

  it('"Clear all" resets every filter in the panel', async () => {
    const wrapper = await mountPanel({
      filters: { ...empty, tags: ['main', 'spicy'], time: { lo: 15, hi: 60 }, kids: { lo: 5, hi: 10 } },
    })

    const clear = [...drawer().querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Clear all',
    )!
    clear.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual(empty)
    expect(drawer().querySelector('.slider-value')?.textContent).toBe('Any time')
  })

  it('shows "Show N recipes" with the result count and only closes the panel', async () => {
    const wrapper = await mountPanel({ resultCount: 3 })

    const show = [...drawer().querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Show'),
    )!
    expect(show.textContent?.trim()).toBe('Show 3 recipes')

    show.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('update:visible')?.at(-1)).toEqual([false])
    expect(wrapper.emitted('change')).toBeUndefined()
  })

  it('closes with the "×" button labelled "Close filters"', async () => {
    const wrapper = await mountPanel()

    const close = drawer().querySelector('button[aria-label="Close filters"]')!
    expect(close).toBeDefined()
    close.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('update:visible')?.at(-1)).toEqual([false])
  })
})