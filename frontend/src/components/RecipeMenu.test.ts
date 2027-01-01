import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import RecipeMenu from './RecipeMenu.vue'

/** Mounts the menu attached to the body, so focus works as in the page. */
function mountMenu(onDelete?: () => void): VueWrapper {
  return mount(RecipeMenu, { attachTo: document.body, props: onDelete ? { onDelete } : {} })
}

const moreButton = (wrapper: VueWrapper) => wrapper.get('button[aria-label="More actions"]')
const menu = (wrapper: VueWrapper) => wrapper.find('[role="menu"]')
const entry = (wrapper: VueWrapper) => wrapper.get('[role="menuitem"]')

/** Opens the menu and returns the focused entry. */
async function openMenu(wrapper: VueWrapper) {
  await moreButton(wrapper).trigger('click')
  return entry(wrapper)
}

afterEach(() => {
  // The spies on the document must not reach the next test (review R2).
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('RecipeMenu', () => {
  it('opens the menu with the focus on the entry, and "⋯" says it is expanded (scenario "Open the menu")', async () => {
    const wrapper = mountMenu()

    expect(menu(wrapper).exists()).toBe(false)
    expect(moreButton(wrapper).attributes('aria-expanded')).toBe('false')
    expect(moreButton(wrapper).attributes('aria-haspopup')).toBe('menu')

    const focused = await openMenu(wrapper)

    expect(menu(wrapper).exists()).toBe(true)
    expect(focused.text()).toBe('Delete recipe')
    expect(document.activeElement).toBe(focused.element)
    expect(moreButton(wrapper).attributes('aria-expanded')).toBe('true')
    // The entry takes the focus, so it leaves the tab order (task 1.1).
    expect(focused.attributes('tabindex')).toBe('-1')
  })

  it('keeps the focus on the entry for Arrow keys, Home and End, and does not scroll the page', async () => {
    const wrapper = mountMenu()
    const focused = await openMenu(wrapper)

    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      focused.element.dispatchEvent(event)
      // The one entry keeps the focus; the page must not scroll under it.
      expect(event.defaultPrevented, key).toBe(true)
      expect(document.activeElement, key).toBe(focused.element)
    }
  })

  it('leaves Arrow keys, Home and End to the page while the menu is closed (review R1)', async () => {
    const wrapper = mountMenu()
    const notPrevented = (target: HTMLElement) => {
      for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
        target.dispatchEvent(event)
        // A closed menu never scrolls the page on its own.
        expect(event.defaultPrevented, key).toBe(false)
      }
    }

    // The focus sits on "⋯" before the menu opens.
    notPrevented(moreButton(wrapper).element)

    // And after the menu was opened and closed again, e.g. with Escape.
    await openMenu(wrapper)
    const escaped = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    entry(wrapper).element.dispatchEvent(escaped)
    await nextTick()
    expect(menu(wrapper).exists()).toBe(false)
    notPrevented(moreButton(wrapper).element)
  })

  it('closes the menu on Escape and puts the focus on "⋯" (scenario "Close the menu by keyboard")', async () => {
    const wrapper = mountMenu()
    await openMenu(wrapper)

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    entry(wrapper).element.dispatchEvent(event)
    await nextTick()

    expect(menu(wrapper).exists()).toBe(false)
    expect(document.activeElement).toBe(moreButton(wrapper).element)
  })

  it('closes the menu on Tab and moves the focus to "⋯", so the next Tab leaves the menu (scenario "Close the menu by keyboard")', async () => {
    const wrapper = mountMenu()
    await openMenu(wrapper)

    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    entry(wrapper).element.dispatchEvent(event)
    await nextTick()

    expect(menu(wrapper).exists()).toBe(false)
    // The browser moves the focus on from "⋯" itself; jsdom has no Tab order,
    // so the test checks the element the default action starts from.
    expect(document.activeElement).toBe(moreButton(wrapper).element)
  })

  it('closes the menu on a second press on "⋯" and emits nothing (scenario "Close the menu by mouse or touch")', async () => {
    const onDelete = vi.fn()
    const wrapper = mountMenu(onDelete)
    await openMenu(wrapper)

    await moreButton(wrapper).trigger('click')

    expect(menu(wrapper).exists()).toBe(false)
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('closes the menu on a press outside, e.g. on plain text, and emits nothing (scenario "Close the menu by mouse or touch")', async () => {
    const onDelete = vi.fn()
    const wrapper = mountMenu(onDelete)
    await openMenu(wrapper)

    // A press outside is a pointerdown on the document (design D3).
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()

    expect(menu(wrapper).exists()).toBe(false)
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('ignores a pointerdown inside the menu', async () => {
    const wrapper = mountMenu()
    await openMenu(wrapper)

    entry(wrapper).element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()

    expect(menu(wrapper).exists()).toBe(true)
  })

  it('focuses "⋯", closes the menu and then emits delete once, in this order (design D2)', async () => {
    const states: Array<{ focusedOnMore: boolean; menuGone: boolean }> = []
    const wrapper = mountMenu(() =>
      states.push({
        focusedOnMore: document.activeElement === moreButton(wrapper).element,
        menuGone: !document.body.querySelector('[role="menu"]'),
      }),
    )
    await openMenu(wrapper)

    await entry(wrapper).trigger('click')

    expect(wrapper.emitted('delete')).toHaveLength(1)
    expect(states).toEqual([{ focusedOnMore: true, menuGone: true }])
  })

  it('leaves no pointerdown listener on the document after the menu closes', async () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const wrapper = mountMenu()

    await openMenu(wrapper)
    const added = add.mock.calls.filter(([type]) => type === 'pointerdown')
    expect(added).toHaveLength(1)

    await moreButton(wrapper).trigger('click')

    expect(remove).toHaveBeenCalledWith('pointerdown', added[0]![1])
  })

  it('removes the pointerdown listener when the component unmounts while the menu is open', async () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const wrapper = mountMenu()
    await openMenu(wrapper)
    const handler = add.mock.calls.find(([type]) => type === 'pointerdown')![1]

    wrapper.unmount()

    expect(remove).toHaveBeenCalledWith('pointerdown', handler)
  })
})