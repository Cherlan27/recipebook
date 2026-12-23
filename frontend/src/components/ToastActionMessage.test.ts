/**
 * The toast with an action (design D7): the component in the `message` slot of
 * `<Toast>` owns its 10-second timer, pauses on pointer and focus and closes
 * the toast itself. Toasts without an action keep the default content.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import ToastEventBus from 'primevue/toasteventbus'
import type { VueWrapper } from '@vue/test-utils'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import ToastActionMessage from './ToastActionMessage.vue'

interface Mounted {
  wrapper: VueWrapper
  removed: unknown[]
}

let removeListener: ((event: unknown) => void) | undefined

function mountMessage(message: Record<string, unknown>): Mounted {
  const removed: unknown[] = []
  const onRemove = (event: unknown) => removed.push(event)
  ToastEventBus.on('remove', onRemove)
  removeListener = onRemove
  const wrapper = mountWithPrimeVue(ToastActionMessage, { props: { message } })
  return { wrapper, removed }
}

const withUndo = {
  severity: 'success',
  summary: '“Curry” removed from Sat 26 Dec.',
  action: { label: 'Undo', callback: () => undefined },
}

afterEach(() => {
  vi.useRealTimers()
  if (removeListener !== undefined) ToastEventBus.off('remove', removeListener)
  removeListener = undefined
})

describe('a toast with an action', () => {
  it('names the action and shows summary and detail', () => {
    const { wrapper } = mountMessage(withUndo)

    expect(wrapper.get('button.toast-action').text()).toBe('Undo')
    expect(wrapper.find('.p-toast-summary').text()).toBe(withUndo.summary)
  })

  it('closes the toast after ten seconds', () => {
    vi.useFakeTimers()
    const { removed } = mountMessage(withUndo)

    vi.advanceTimersByTime(9_500)
    expect(removed).toHaveLength(0)
    vi.advanceTimersByTime(750)
    expect(removed).toHaveLength(1)
  })

  it('runs the callback and closes when the action is used', () => {
    vi.useFakeTimers()
    const callback = vi.fn()
    const { wrapper, removed } = mountMessage({ ...withUndo, action: { label: 'Undo', callback } })

    wrapper.get('button.toast-action').trigger('click')

    expect(callback).toHaveBeenCalledOnce()
    expect(removed).toHaveLength(1)
  })

  it('focus stops the time and the toast closes after the focus leaves', () => {
    vi.useFakeTimers()
    const { wrapper, removed } = mountMessage(withUndo)
    const button = wrapper.get('button.toast-action').element
    // jsdom does not fire focus events on .focus(); the events the component
    // listens to are dispatched, as a real browser fires them.
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))

    vi.advanceTimersByTime(15_000)
    expect(removed).toHaveLength(0)

    // The focus leaves the toast: the time starts again.
    wrapper.element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    vi.advanceTimersByTime(10_000)
    expect(removed).toHaveLength(1)
  })

  it('the focus keeps the time stopped when the pointer leaves (review R9)', () => {
    vi.useFakeTimers()
    const { wrapper, removed } = mountMessage(withUndo)
    const button = wrapper.get('button.toast-action').element
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    wrapper.get('.toast-content').trigger('mouseenter')

    // The pointer leaves while the focus stays: the time keeps stopping.
    wrapper.get('.toast-content').trigger('mouseleave')
    vi.advanceTimersByTime(15_000)
    expect(removed).toHaveLength(0)

    wrapper.element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    vi.advanceTimersByTime(10_000)
    expect(removed).toHaveLength(1)
  })

  it('the pointer stops the time and starts again when it leaves', () => {
    vi.useFakeTimers()
    const { wrapper, removed } = mountMessage(withUndo)

    wrapper.get('.toast-content').trigger('mouseenter')
    vi.advanceTimersByTime(15_000)
    expect(removed).toHaveLength(0)

    wrapper.get('.toast-content').trigger('mouseleave')
    vi.advanceTimersByTime(10_000)
    expect(removed).toHaveLength(1)
  })
})

describe('a toast without an action', () => {
  it('keeps the default content and starts no timer of its own', () => {
    vi.useFakeTimers()
    const message = { severity: 'error', summary: 'Could not delete the recipe.', life: 5000 }
    const { wrapper, removed } = mountMessage(message)

    expect(wrapper.find('button.toast-action').exists()).toBe(false)
    expect(wrapper.find('.p-toast-summary').text()).toBe(message.summary)
    expect(wrapper.find('.p-toast-message-icon').exists()).toBe(true)

    vi.advanceTimersByTime(15_000)
    expect(removed).toHaveLength(0)
  })

  it('shows the severity icon like the default message', () => {
    const { wrapper } = mountMessage({ severity: 'success', summary: '“Curry” was deleted.' })

    expect(wrapper.find('svg.p-toast-message-icon').exists()).toBe(true)
  })
})