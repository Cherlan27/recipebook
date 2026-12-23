/**
 * The login dialog above the recipe form (task 9.2, design D8): an ended
 * session while saving opens the dialog, the input stays, and "Log in and
 * save" repeats the save once.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { RouterView, createMemoryHistory, createRouter } from 'vue-router'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import { routes } from '../router'
import { currentUser, markLoggedOut } from '../auth'

function response(status: number, body?: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

type Handler = () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

/** Stubs fetch with handlers keyed by "METHOD url"; unknown keys answer 404. */
function stubApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn((url: string, init?: { method?: string }) => {
    const handler = handlers[`${init?.method ?? 'GET'} ${url}`]
    if (handler === undefined) return Promise.resolve(response(404))
    return handler()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const detailRecipe = {
  id: 4,
  nr: 12,
  name: 'Pasta',
  effort: null,
  time_minutes: null,
  servings: null,
  kids_favorite: null,
  ingredients: null,
  steps: null,
  tags: [],
  created_at: '2026-10-01T10:00:00',
  updated_at: '2026-10-01T10:00:00',
}

async function mountForm(
  path: string,
  options: { stubs?: Record<string, boolean> } = {},
) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      media: '',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  )
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const host = document.createElement('div')
  document.body.appendChild(host)
  const wrapper = mountWithPrimeVue(RouterView, {
    global: { plugins: [router], stubs: options.stubs },
    attachTo: host,
  })
  await flushPromises()
  return { wrapper, router }
}

const dialog = () => document.querySelector('.p-dialog')

function dialogButton(label: string): HTMLButtonElement {
  const button = [...(dialog()?.querySelectorAll('button') ?? [])].find((b) =>
    b.textContent?.includes(label),
  )
  if (button === null) throw new Error(`No button "${label}" in the dialog`)
  return button as HTMLButtonElement
}

const passwordInput = () =>
  document.querySelector<HTMLInputElement>('#dialog-login-password') as HTMLInputElement
const usernameInput = () =>
  document.querySelector<HTMLInputElement>('#dialog-login-username') as HTMLInputElement

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  markLoggedOut()
  document.body.innerHTML = ''
})

describe('the login dialog after an expired session while saving', () => {
  it('logs in, repeats the save of an existing recipe once and opens its page', async () => {
    currentUser.value = 'Anna'
    let putCount = 0
    const fetchMock = stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes/4': () => Promise.resolve(response(200, detailRecipe)),
      'PUT /api/recipes/4': () => {
        putCount += 1
        return Promise.resolve(
          putCount === 1 ? response(401) : response(200, { ...detailRecipe, name: 'Pasta with bread' }),
        )
      },
      'POST /api/auth/login': () => Promise.resolve(response(200, { username: 'Anna' })),
    })
    const { wrapper, router } = await mountForm('/recipes/4/edit')

    await wrapper.get('#name').setValue('Pasta with bread')
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()

    expect(dialog()).not.toBeNull()
    expect(document.body.textContent).toContain('Log in to save your recipe')
    expect(document.body.textContent).toContain(
      'Your login has expired. Your input is still here and will be saved after you log in.',
    )

    passwordInput().value = 'new-test-password'
    passwordInput().dispatchEvent(new Event('input'))
    await flushPromises()
    dialogButton('Log in and save').click()
    await flushPromises()

    const puts = fetchMock.mock.calls.filter(
      ([, init]) => (init as { method?: string } | undefined)?.method === 'PUT',
    )
    expect(puts).toHaveLength(2)
    expect(JSON.parse((puts[1]![1] as { body: string }).body).name).toBe('Pasta with bread')
    expect(router.currentRoute.value.path).toBe('/recipes/4')
    expect(dialog()).toBeNull()
  })

  it('logs in and saves a new recipe', async () => {
    currentUser.value = 'Anna'
    let postCount = 0
    stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes': () => Promise.resolve(response(200, { items: [], total: 0 })),
      'POST /api/recipes': () => {
        postCount += 1
        return Promise.resolve(
          postCount === 1 ? response(401) : response(201, { ...detailRecipe, id: 7, nr: 1 }),
        )
      },
      'POST /api/auth/login': () => Promise.resolve(response(200, { username: 'Anna' })),
    })
    const { wrapper, router } = await mountForm('/recipes/new')

    await wrapper.get('#name').setValue('Lentil soup')
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    expect(dialog()).not.toBeNull()

    passwordInput().value = 'new-test-password'
    passwordInput().dispatchEvent(new Event('input'))
    await flushPromises()
    dialogButton('Log in and save').click()
    await flushPromises()

    // The recipe was posted twice: the first attempt failed with 401, the
    // repeated save after the login went through.
    expect(postCount).toBe(2)
    expect(router.currentRoute.value.path).toBe('/recipes/7')
  })

  it('keeps the dialog open with one message after a wrong password', async () => {
    currentUser.value = 'Anna'
    let putCount = 0
    stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes/4': () => Promise.resolve(response(200, detailRecipe)),
      'PUT /api/recipes/4': () => {
        putCount += 1
        return Promise.resolve(response(putCount === 1 ? 401 : 200, detailRecipe))
      },
      'POST /api/auth/login': () => Promise.resolve(response(401)),
    })
    const { wrapper } = await mountForm('/recipes/4/edit')

    await wrapper.get('#name').setValue('Pasta with bread')
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    passwordInput().value = 'wrong-password'
    passwordInput().dispatchEvent(new Event('input'))
    await flushPromises()
    dialogButton('Log in and save').click()
    await flushPromises()

    expect(dialog()).not.toBeNull()
    expect(dialog()?.textContent).toContain('Login failed')
    expect(dialog()?.textContent).toContain('The username or password is wrong.')
    expect(usernameInput().value).toBe('Anna')  // the username stays
    expect(passwordInput().value).toBe('')      // the password is empty
    expect((wrapper.get('#name').element as HTMLInputElement).value).toBe('Pasta with bread')
  })

  it('closes on "Not now", keeps the input and opens again on the next save', async () => {
    currentUser.value = 'Anna'
    stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes/4': () => Promise.resolve(response(200, detailRecipe)),
      // The session stays expired: every save attempt answers 401.
      'PUT /api/recipes/4': () => Promise.resolve(response(401)),
    })
    const { wrapper } = await mountForm('/recipes/4/edit')

    await wrapper.get('#name').setValue('Pasta with bread')
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    expect(dialog()).not.toBeNull()

    dialogButton('Not now').click()
    await flushPromises()
    expect(dialog()).toBeNull()
    expect((wrapper.get('#name').element as HTMLInputElement).value).toBe('Pasta with bread')

    // The next save opens the dialog again (spec login-ui).
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    expect(dialog()).not.toBeNull()
  })

  it('starts the focus in the password field and returns it to the save button', async () => {
    currentUser.value = 'Anna'
    let putCount = 0
    stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes/4': () => Promise.resolve(response(200, detailRecipe)),
      'PUT /api/recipes/4': () => {
        putCount += 1
        return Promise.resolve(response(putCount === 1 ? 401 : 200, detailRecipe))
      },
    })
    const { wrapper } = await mountForm('/recipes/4/edit')
    const saveButton = wrapper.get('button[type="submit"]').element as HTMLButtonElement
    saveButton.focus()

    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(passwordInput())

    // Escape works like "Not now".
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    await flushPromises()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(saveButton)
  })

  // In a real browser the save button is disabled while the
  // save runs, so the focus sits on <body> when the dialog opens. The dialog
  // must not rely on the remembered element: the focus returns to the save
  // button even when the focus was elsewhere while the dialog opened.
  it('returns the focus to the save button when the focus was elsewhere while the dialog opened', async () => {
    currentUser.value = 'Anna'
    stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes/4': () => Promise.resolve(response(200, detailRecipe)),
      'PUT /api/recipes/4': () => Promise.resolve(response(401)),
    })
    const { wrapper } = await mountForm('/recipes/4/edit')
    const saveButton = wrapper.get('button[type="submit"]').element as HTMLButtonElement

    ;(wrapper.get('#name').element as HTMLInputElement).focus()
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    expect(dialog()).not.toBeNull()

    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    await flushPromises()

    expect(document.activeElement).toBe(saveButton)
  })

  it('closes the dialog and shows the error when the repeated save fails', async () => {
    currentUser.value = 'Anna'
    let putCount = 0
    stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes/4': () => Promise.resolve(response(200, detailRecipe)),
      'PUT /api/recipes/4': () => {
        putCount += 1
        return Promise.resolve(
          putCount === 1
            ? response(401)
            : response(422, { detail: [{ loc: ['body', 'name'], msg: 'Name is required' }] }),
        )
      },
      'POST /api/auth/login': () => Promise.resolve(response(200, { username: 'Anna' })),
    })
    const { wrapper } = await mountForm('/recipes/4/edit')

    await wrapper.get('#name').setValue('Pasta with bread')
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    passwordInput().value = 'new-test-password'
    passwordInput().dispatchEvent(new Event('input'))
    await flushPromises()
    dialogButton('Log in and save').click()
    await flushPromises()

    expect(dialog()).toBeNull()
    expect(wrapper.text()).toContain('The recipe was not saved')
  })

  // In a real browser the dialog hide transition runs after the repeated save
  // has already failed, so `after-hide` fires after the form focused its error
  // alert. The dialog closed by a login must not move the focus then (spec
  // login-ui, "Save fails after the login"). jsdom has no CSS transitions and
  // Vue Test Utils stubs <transition> away, so the test enables the transition
  // and drives it with timers: a faked requestAnimationFrame and a faked 0.3 s
  // transition duration make `after-hide` fire only when the timers advance,
  // that is after the repeated save failed and the alert has the focus.
  it('keeps the focus on the error alert when the dialog hides after the login', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'requestAnimationFrame',
      (callback: FrameRequestCallback) => setTimeout(() => callback(0), 0) as unknown as number,
    )
    const realGetComputedStyle = window.getComputedStyle.bind(window)
    vi.stubGlobal('getComputedStyle', (element: Element) => {
      const styles = realGetComputedStyle(element)
      return new Proxy(styles, {
        get(target, property) {
          if (property === 'transitionDuration') return '0.3s'
          if (property === 'transitionDelay') return '0s'
          return Reflect.get(target, property)
        },
      })
    })
    currentUser.value = 'Anna'
    let putCount = 0
    stubApi({
      'GET /api/tags': () => Promise.resolve(response(200, [])),
      'GET /api/recipes/4': () => Promise.resolve(response(200, detailRecipe)),
      'PUT /api/recipes/4': () => {
        putCount += 1
        return Promise.resolve(
          putCount === 1
            ? response(401)
            : response(422, { detail: [{ loc: ['body', 'name'], msg: 'Name is required' }] }),
        )
      },
      'POST /api/auth/login': () => Promise.resolve(response(200, { username: 'Anna' })),
    })
    const { wrapper } = await mountForm('/recipes/4/edit', { stubs: { transition: false } })

    await wrapper.get('#name').setValue('Pasta with bread')
    await wrapper.get('button[type="submit"]').trigger('click')
    await flushPromises()
    passwordInput().value = 'new-test-password'
    passwordInput().dispatchEvent(new Event('input'))
    await flushPromises()
    dialogButton('Log in and save').click()
    await flushPromises()

    // The repeated save has already failed and the form focused its error
    // alert; the dialog is closing but its hide transition still runs.
    const alert = document.querySelector('[role="alert"]')
    expect(alert).not.toBeNull()
    expect(document.activeElement).toBe(alert)

    // Let the hide transition finish, so the dialog emits after-hide.
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(alert)
  })
})