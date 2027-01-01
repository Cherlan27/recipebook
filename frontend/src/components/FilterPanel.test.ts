import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import FilterPanel from './FilterPanel.vue'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import type { Filters } from '../recipeFilter'

const empty: Filters = { q: '', tags: [], time: null, effort: null, kids: null, mealPrep: false }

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

function timeValue(): string {
  return drawer().querySelector('.slider-value')?.textContent ?? ''
}

async function pressKey(handle: Element, code: string) {
  handle.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }))
  await flushPromises()
}

/** Gives the slider root a layout so pointer positions map onto the stops. */
function stubSliderGeometry(handle: Element, width = 70) {
  const root = handle.parentElement as HTMLElement
  Object.defineProperty(root, 'offsetWidth', { value: width, configurable: true })
}

/** A click on the slider bar at a position; jsdom has no layout (R13). */
function barClick(handle: Element, clientX: number): void {
  const root = handle.parentElement as HTMLElement
  const event = new MouseEvent('click', { bubbles: true })
  Object.defineProperty(event, 'clientX', { value: clientX })
  root.dispatchEvent(event)
}

/** A document mousemove at a page position; jsdom has no pageX on MouseEvent. */
function pointerMove(pageX: number): MouseEvent {
  const event = new MouseEvent('mousemove', { bubbles: true })
  Object.defineProperty(event, 'pageX', { value: pageX })
  return event
}

function showButton(): HTMLElement {
  return [...drawer().querySelectorAll('button')].find((button) =>
    button.textContent?.includes('Show'),
  )! as HTMLElement
}

// Mounted panels of the running test; afterEach unmounts them so their
// document-level listeners do not react to the next test's events.
const mounted: { unmount: () => void }[] = []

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
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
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

  it('keeps a pending slider change when an echo of its own change lands (R9)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel()

    // A key change on the time slider is pending (committed 300 ms after the key).
    await pressKey(sliders()[0]!, 'ArrowRight')

    // A tag toggle lands and its echo comes back from the address; the pending
    // slider change must survive and commit too.
    options()[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    await wrapper.setProps({ filters: { ...empty, tags: ['main'] } })
    await vi.advanceTimersByTimeAsync(300)

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({
      ...empty,
      tags: ['main'],
      time: { lo: 15, hi: null },
    })
  })

  it('does not reset the sliders while a pointer drag runs (R9)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    from.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await flushPromises()
    document.dispatchEvent(pointerMove(20)) // stop 2
    await flushPromises()

    // The address changes mid-drag to another value: the running drag must
    // not be reset under the pointer.
    await wrapper.setProps({ filters: { ...empty, time: { lo: 0, hi: 30 } } })

    document.dispatchEvent(pointerMove(40)) // stop 4
    await flushPromises()
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 60, hi: 60 } })
  })

  it('gives every thumb its own accessible name (R11)', async () => {
    await mountPanel()

    // aria-labelledby on the Slider would win over the per-thumb aria-label
    // and rename every thumb to the group label.
    const names = sliders().map((handle) => handle.getAttribute('aria-label'))
    expect(names).toEqual([
      'Time, from',
      'Time, to',
      'Effort, from',
      'Effort, to',
      "Kids' favorite, from",
      "Kids' favorite, to",
    ])
    for (const handle of sliders()) {
      expect(handle.getAttribute('aria-labelledby')).toBeNull()
    }
  })

  it('says that a narrowed range leaves out recipes without a value', async () => {
    await mountPanel()

    expect(drawer().querySelector('.note')?.textContent).toContain(
      'A narrowed range leaves out recipes without a value for it.',
    )
  })

  it('"Clear all" resets every filter in the panel', async () => {
    const wrapper = await mountPanel({
      filters: { ...empty, tags: ['main', 'spicy'], time: { lo: 15, hi: 60 }, kids: { lo: 5, hi: 10 }, mealPrep: true },
    })

    const clear = [...drawer().querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Clear all',
    )!
    clear.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual(empty)
    expect(drawer().querySelector('.slider-value')?.textContent).toBe('Any time')
    // Scenario "Clear all resets the switch" (panel): the switch turns off.
    expect(drawer().querySelector<HTMLInputElement>('#filter-meal-prep')?.checked).toBe(false)
  })

  it('shows the meal prep switch between the tags and the time (scenario "Switch filters at once")', async () => {
    await mountPanel({ filters: { ...empty, mealPrep: true } })

    const input = drawer().querySelector<HTMLInputElement>('#filter-meal-prep')
    expect(input).not.toBeNull()
    expect(input?.checked).toBe(true)
    expect(input?.getAttribute('role')).toBe('switch')
    expect(input?.getAttribute('aria-labelledby')).toBeTruthy()
    // The switch stands in its own group between the tag options and the time slider.
    const groups = [...drawer().querySelectorAll('.filter-group')]
    const group = input?.closest('.filter-group')
    expect(groups.indexOf(group!)).toBe(1)
    expect(group?.querySelector('.switch-name')?.textContent).toBe('Meal prep')
    expect(group?.querySelector('.hint')?.textContent).toBe('Show only recipes to cook ahead.')
  })

  it('emits the filter at once when the switch is turned on and off (scenario "Switch filters at once")', async () => {
    const wrapper = await mountPanel()

    const input = drawer().querySelector<HTMLInputElement>('#filter-meal-prep')!
    input.checked = true
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, mealPrep: true })

    input.checked = false
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual(empty)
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

  // R3: every way to close the panel applies a pending keyboard change.
  it('applies a pending keyboard change when "Show N recipes" closes the panel (R3)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })

    await pressKey(sliders()[0]!, 'ArrowRight')
    await vi.advanceTimersByTimeAsync(100) // the 300 ms commit has not fired yet

    showButton().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('update:visible')?.at(-1)).toEqual([false])
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 30, hi: 60 } })
  })

  it('applies a pending keyboard change when "×" closes the panel (R3)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })

    await pressKey(sliders()[0]!, 'ArrowRight')
    await vi.advanceTimersByTimeAsync(100)

    const close = drawer().querySelector('button[aria-label="Close filters"]')!
    close.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('update:visible')?.at(-1)).toEqual([false])
    // The change is applied at once, not only when the old timer would fire.
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 30, hi: 60 } })
  })

  it('applies a pending keyboard change when the backdrop closes the panel (R3)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })

    await pressKey(sliders()[0]!, 'ArrowRight')
    await vi.advanceTimersByTimeAsync(100)

    const mask = document.querySelector('.p-drawer-mask') as HTMLElement
    mask.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('update:visible')?.at(-1)).toEqual([false])
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 30, hi: 60 } })
  })

  // Escape closes through the Drawer's `update:visible` like the backdrop; jsdom
  // never runs the Drawer's enter transition, so the key path is not testable here.

  // R5: a pointer drag requests the list only on release, keys 300 ms after the last key.
  it('requests the list only on release of a pointer drag, also after a long pause (R5)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    from.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await flushPromises()
    document.dispatchEvent(pointerMove(20)) // stop 1 -> 2
    await flushPromises()

    // The thumb rests for more than 300 ms mid-drag: no request yet.
    await vi.advanceTimersByTimeAsync(400)
    expect(wrapper.emitted('change')).toBeUndefined()

    document.dispatchEvent(pointerMove(30)) // stop 3
    await flushPromises()
    document.dispatchEvent(pointerMove(40)) // stop 4
    await flushPromises()
    expect(timeValue()).toBe('60 min') // both thumbs on 60

    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('change')).toHaveLength(1)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 60, hi: 60 } })
  })

  // R6: the thumbs stay apart; the moved bound stops at the other one.
  it('stops the from thumb at the other thumb over four steps (R6)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })
    const from = sliders()[0]!

    await pressKey(from, 'ArrowRight')
    expect(timeValue()).toBe('30–60 min')
    await pressKey(from, 'ArrowRight')
    expect(timeValue()).toBe('45–60 min')
    await pressKey(from, 'ArrowRight')
    expect(timeValue()).toBe('60 min') // both thumbs on 60
    // One more step: the from thumb stays; the equal-thumb rule moves the upper bound.
    await pressKey(from, 'ArrowRight')
    expect(timeValue()).toBe('60–90 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 60, hi: 90 } })
  })

  it('moves the lower bound for three steps down from equal thumbs, on either handle (R6)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 60, hi: 60 } } })
    const to = sliders()[1]!

    await pressKey(to, 'ArrowLeft')
    expect(timeValue()).toBe('45–60 min')
    await pressKey(to, 'ArrowLeft')
    expect(timeValue()).toBe('30–60 min')
    await pressKey(to, 'ArrowLeft')
    expect(timeValue()).toBe('15–60 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 15, hi: 60 } })
  })

  it('moves the upper bound for three steps up from equal thumbs, on either handle (R6)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 60, hi: 60 } } })
    const from = sliders()[0]!

    await pressKey(from, 'ArrowRight')
    expect(timeValue()).toBe('60–90 min')
    await pressKey(from, 'ArrowRight')
    expect(timeValue()).toBe('60–120 min')
    await pressKey(from, 'ArrowRight')
    expect(timeValue()).toBe('From 60 min') // the upper bound is the open top stop

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 60, hi: null } })
  })

  it('keeps the moved bound over three drag steps down from equal thumbs (R6)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 60, hi: 60 } } })
    const to = sliders()[1]!
    stubSliderGeometry(to)

    // Drag the "to" thumb down from stop 4: 40, 30, 20 px are stops 3, 2, 1... but the
    // slider moves the handle it grabbed; the moved bound is the lower one (R6).
    to.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await flushPromises()
    document.dispatchEvent(pointerMove(30))
    await flushPromises()
    document.dispatchEvent(pointerMove(20))
    await flushPromises()
    document.dispatchEvent(pointerMove(10))
    await flushPromises()
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    await flushPromises()

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 15, hi: 60 } })
  })

  it('keeps the moved bound within one drag past the other thumb (R6)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    // One drag from stop 1 to stop 7, past the "to" thumb on stop 4.
    from.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await flushPromises()
    for (const px of [20, 30, 40, 50, 60, 70]) {
      document.dispatchEvent(pointerMove(px))
      await flushPromises()
    }
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    await flushPromises()

    // The from thumb stops at 60; the to thumb never moves with it.
    expect(wrapper.emitted('change')).toHaveLength(1)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 60, hi: 60 } })

    // The browser fires a click on the slider after the drag's mouseup; it
    // belongs to the drag and must not act as a bar click (R6).
    const root = from.parentElement as HTMLElement
    const click = new MouseEvent('click', { bubbles: true })
    Object.defineProperty(click, 'pageX', { value: 70 })
    root.dispatchEvent(click)
    await vi.advanceTimersByTimeAsync(400)

    expect(wrapper.emitted('change')).toHaveLength(1)
  })

  // R13: a click or tap on the bar moves the nearest thumb to the nearest stop.
  it('moves the nearest thumb to the nearest stop on a bar click (R13)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    // A click at value 5 (90 min): the "to" thumb on 4 is the nearest one.
    barClick(from, 50)
    await flushPromises()
    expect(timeValue()).toBe('15–90 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 15, hi: 90 } })
  })

  it('moves the lower thumb when the bar click is left of both thumbs (R13)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 15, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    // A click at value 0: the lower thumb moves to stop 0.
    barClick(from, 0)
    await flushPromises()
    expect(timeValue()).toBe('Up to 60 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 0, hi: 60 } })
  })

  it('moves the lower thumb on a bar click at equal distance (R13)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 0, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    // Thumbs on 0 and 4; a click at value 2 is equally distant: the lower
    // thumb moves to stop 2.
    barClick(from, 20)
    await flushPromises()
    expect(timeValue()).toBe('30–60 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 30, hi: 60 } })
  })

  it('moves the lower bound on a bar click left of equal thumbs (R13)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 60, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    // Both thumbs on stop 4; a click left of them (value 1) moves the lower bound.
    barClick(from, 10)
    await flushPromises()
    expect(timeValue()).toBe('15–60 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 15, hi: 60 } })
  })

  it('moves the upper bound on a bar click right of equal thumbs (R13)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 60, hi: 60 } } })
    const to = sliders()[1]!
    stubSliderGeometry(to)

    // Both thumbs on stop 4; a click right of them (value 5) moves the upper bound.
    barClick(to, 50)
    await flushPromises()
    expect(timeValue()).toBe('60–90 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 60, hi: 90 } })
  })

  it('takes a bar click right after a drag of the other thumb (R13)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({ filters: { ...empty, time: { lo: 30, hi: 60 } } })
    const from = sliders()[0]!
    stubSliderGeometry(from)

    // Drag the "from" thumb from stop 2 to just before stop 1 and release.
    from.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await flushPromises()
    document.dispatchEvent(pointerMove(9)) // value 0.9: stops at stop 1
    await flushPromises()
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 15, hi: 60 } })

    // The click the browser sends at the end of the drag must not move anything (R6).
    barClick(from, 10)
    await vi.advanceTimersByTimeAsync(400)
    expect(wrapper.emitted('change')).toHaveLength(1)

    // A later bar click works: at value 5 the "to" thumb on 4 is the nearest one.
    barClick(from, 50)
    await flushPromises()
    expect(timeValue()).toBe('15–90 min')

    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.emitted('change')).toHaveLength(2)
    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({ ...empty, time: { lo: 15, hi: 90 } })
  })

  // R8: an address range between the stops shows the nearest stops, and one
  // slider never changes the other ranges.
  it('shows the nearest stops for an address range between the stops (R8)', async () => {
    await mountPanel({ filters: { ...empty, time: { lo: 22, hi: 50 } } })

    expect(timeValue()).toBe('15–45 min')
    const handles = sliders()
    expect(handles[0]!.getAttribute('aria-valuetext')).toBe('from 15 min')
    expect(handles[1]!.getAttribute('aria-valuetext')).toBe('to 45 min')
  })

  it('changes only the moved range when a slider commits (R8)', async () => {
    vi.useFakeTimers()
    const wrapper = await mountPanel({
      filters: { ...empty, time: { lo: 15, hi: 60 }, effort: { lo: 1, hi: 2 } },
    })

    // Move the effort "to" thumb from Medium to Elaborate; the time filter stays.
    await pressKey(sliders()[3]!, 'ArrowRight')
    await vi.advanceTimersByTimeAsync(300)

    expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({
      ...empty,
      time: { lo: 15, hi: 60 },
      effort: null,
    })
  })
})