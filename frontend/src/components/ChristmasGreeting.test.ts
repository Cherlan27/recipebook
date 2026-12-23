import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import ChristmasGreeting from './ChristmasGreeting.vue'

let wrapper: VueWrapper
const open = () => (wrapper = mount(ChristmasGreeting, { attachTo: document.body }))
const dialog = () => wrapper.get('dialog').element

afterEach(() => wrapper.unmount())

describe('ChristmasGreeting', () => {
  it('opens a modal dialog named by its heading', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
    open()

    expect(showModal).toHaveBeenCalledOnce()
    expect(dialog().open).toBe(true)
    const name = document.getElementById(dialog().getAttribute('aria-labelledby')!)
    expect(name?.textContent).toBe('Hoho, Merry Christmas')
    showModal.mockRestore()
  })

  it('hides the Santa from screen readers', () => {
    open()
    expect(wrapper.get('svg').attributes('aria-hidden')).toBe('true')
  })

  it('gives "Continue" the focus', () => {
    open()
    expect(document.activeElement?.textContent).toBe('Continue')
  })

  it.each(['.greeting-continue', 'svg', 'dialog'])('closes on a click on %s', async (target) => {
    open()
    await wrapper.get(target).trigger('click')

    expect(dialog().open).toBe(false)
    expect(wrapper.emitted('closed')).toHaveLength(1)
  })

  it('reports when the browser closes the dialog, as on Escape', () => {
    open()
    dialog().close()
    expect(wrapper.emitted('closed')).toHaveLength(1)
  })
})
