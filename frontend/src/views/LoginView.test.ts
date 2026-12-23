import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import { routes } from '../router'
import LoginView from './LoginView.vue'
import { markLoggedOut } from '../auth'

function response(status: number, body?: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

async function mountLogin(query = '') {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(`/login${query}`)
  await router.isReady()
  const wrapper = mountWithPrimeVue(LoginView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

afterEach(() => {
  vi.unstubAllGlobals()
  markLoggedOut()
})

describe('LoginView', () => {
  it('opens the wanted page after a successful login', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(200, { username: 'Anna' }))))
    const { wrapper, router } = await mountLogin('?next=/recipes/5')

    await wrapper.get('input[name="username"]').setValue('anna')
    await wrapper.get('input[name="password"]').setValue('test-password-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/recipes/5')
  })

  it('opens the overview when the wanted page is foreign', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(200, { username: 'Anna' }))))
    const { wrapper, router } = await mountLogin('?next=//example.com')

    await wrapper.get('input[name="username"]').setValue('anna')
    await wrapper.get('input[name="password"]').setValue('test-password-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/')
  })

  it('shows the notice only when the session expired', async () => {
    vi.stubGlobal('fetch', vi.fn())
    const withNotice = await mountLogin('?expired=1')
    expect(withNotice.wrapper.find('.notice').text()).toContain('Please log in again')
    withNotice.wrapper.unmount()

    const without = await mountLogin('?next=/recipes/5')
    expect(without.wrapper.find('.notice').exists()).toBe(false)
  })

  it('shows the brand, the title and the forgotten-password hint, and no header', async () => {
    vi.stubGlobal('fetch', vi.fn())
    const { wrapper } = await mountLogin()

    expect(wrapper.text()).toContain('Recipebook')
    expect(wrapper.text()).toContain('Log in')
    expect(wrapper.text()).toContain(
      'Forgot your password? The person who runs this Recipebook can set a new one.',
    )
    expect(wrapper.find('header').exists()).toBe(false)
  })

  it('supports password managers with the standard autocomplete values', async () => {
    vi.stubGlobal('fetch', vi.fn())
    const { wrapper } = await mountLogin()

    expect(wrapper.get('input[name="username"]').attributes('autocomplete')).toBe('username')
    expect(wrapper.get('input[name="password"]').attributes('autocomplete')).toBe(
      'current-password',
    )
  })
})