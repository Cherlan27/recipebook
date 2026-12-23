import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import LoginForm from './LoginForm.vue'

function response(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  }
}

async function mountForm(props: Record<string, unknown> = {}) {
  const wrapper = mountWithPrimeVue(LoginForm, { props })
  await flushPromises()
  return wrapper
}

async function fill(wrapper: Awaited<ReturnType<typeof mountForm>>, username: string, password: string) {
  await wrapper.get('input[name="username"]').setValue(username)
  await wrapper.get('input[name="password"]').setValue(password)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('LoginForm', () => {
  it('sends the credentials and announces the logged-in user', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(response(200, { username: 'Anna' })))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountForm()

    await fill(wrapper, 'anna', 'test-password-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('logged-in')?.[0]).toEqual(['Anna'])
  })

  it('names empty fields and sends no request', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountForm()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Enter your username.')
    expect(wrapper.text()).toContain('Enter your password.')
  })

  it('shows one message for wrong credentials, keeps the username and empties the password', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(401))))
    const wrapper = await mountForm()

    await fill(wrapper, 'anna', 'wrong-password')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.alert').text()).toContain('Login failed')
    expect(wrapper.find('.alert').text()).toContain('The username or password is wrong.')
    expect((wrapper.get('input[name="username"]').element as HTMLInputElement).value).toBe('anna')
    expect((wrapper.get('input[name="password"]').element as HTMLInputElement).value).toBe('')
  })

  it('keeps both inputs when the server is not reachable', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('failed'))))
    const wrapper = await mountForm()

    await fill(wrapper, 'anna', 'test-password-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.alert').text()).toContain('Login is not possible right now')
    expect((wrapper.get('input[name="username"]').element as HTMLInputElement).value).toBe('anna')
    expect((wrapper.get('input[name="password"]').element as HTMLInputElement).value).toBe(
      'test-password-1',
    )
  })

  it('shows the running state and ignores a second submit', async () => {
    let answer: (value: unknown) => void = () => undefined
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          answer = resolve
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountForm()

    await fill(wrapper, 'anna', 'test-password-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('form').attributes('aria-busy')).toBe('true')
    expect(wrapper.text()).toContain('Logging in …')
    const status = wrapper.find('[role="status"]')
    expect(status.exists()).toBe(true)
    expect(status.text()).toBe('Logging in …')
    const submit = wrapper.get('button[type="submit"]')
    expect(submit.attributes('disabled')).toBeDefined()
    expect((wrapper.get('input[name="username"]').element as HTMLInputElement).disabled).toBe(true)

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    answer(response(200, { username: 'Anna' }))
    await flushPromises()
  })

  it('shows and hides the password', async () => {
    const wrapper = await mountForm()

    const toggle = wrapper.get('.password button')
    expect(toggle.text()).toBe('Show')
    expect(toggle.attributes('aria-label')).toBe('Show password')

    await toggle.trigger('click')
    expect(wrapper.get('input[name="password"]').attributes('type')).toBe('text')
    expect(wrapper.get('.password button').text()).toBe('Hide')
    expect(wrapper.get('.password button').attributes('aria-label')).toBe('Hide password')

    await wrapper.get('.password button').trigger('click')
    expect(wrapper.get('input[name="password"]').attributes('type')).toBe('password')
  })

  it('counts the wait down, disables the button and tells screen readers the start and the end', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => response(429, undefined, { 'Retry-After': '30' })),
    )
    const wrapper = await mountForm()

    await fill(wrapper, 'anna', 'test-password-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.alert').text()).toContain('Too many failed attempts')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    // Screen readers hear the start text, not every second.
    expect(wrapper.find('.visually-hidden[role="alert"], .alert .visually-hidden').text()).toContain(
      'Try again in 30 seconds.',
    )
    vi.advanceTimersByTime(6000)
    await flushPromises()
    expect(wrapper.text()).toContain('Try again in 24 seconds.')

    vi.advanceTimersByTime(24000)
    await flushPromises()
    expect(wrapper.text()).toContain('You can try again now.')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('stops the timer when the form is removed', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => response(429, undefined, { 'Retry-After': '30' })),
    )
    const wrapper = await mountForm()

    await fill(wrapper, 'anna', 'test-password-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})