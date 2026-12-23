import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from './router'
import { authGuard, currentUser, markLoggedOut, safeNext } from './auth'

function response(status: number, body?: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

function guardRouter() {
  const router = createRouter({ history: createMemoryHistory(), routes })
  router.beforeEach(authGuard)
  return router
}

afterEach(() => {
  vi.unstubAllGlobals()
  markLoggedOut()
})

describe('the router guard (design D9)', () => {
  it('sends a deep link without a session to the login page with the wanted page', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(response(401)))
    vi.stubGlobal('fetch', fetchMock)
    const router = guardRouter()

    await router.push('/recipes/5')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/recipes/5')
  })

  it('keeps the filters of the wanted page', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(401))))
    const router = guardRouter()

    await router.push('/?q=soup&tags=main')

    expect(router.currentRoute.value.query.next).toBe('/?q=soup&tags=main')
  })

  it('loads the current user only once', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(response(401)))
    vi.stubGlobal('fetch', fetchMock)
    const router = guardRouter()

    await router.push('/recipes/5')
    await router.push('/recipes/6')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('lets the page open when the backend is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('failed'))))
    const router = guardRouter()

    await router.push('/recipes/5')

    expect(router.currentRoute.value.path).toBe('/recipes/5')
  })

  // Corrections A6: "unreachable" is not final. The next navigation asks the
  // backend again, so the header returns when the backend is back.
  it('asks the backend again on the next navigation after an unreachable answer', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('failed'))
      .mockResolvedValueOnce(response(200, { username: 'Anna' }))
    vi.stubGlobal('fetch', fetchMock)
    const router = guardRouter()

    await router.push('/recipes/5')
    expect(router.currentRoute.value.path).toBe('/recipes/5')

    await router.push('/recipes/6')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(currentUser.value).toBe('Anna')
  })

  it('knows the logged-in user and lets the page open', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(200, { username: 'Anna' }))))
    const router = guardRouter()

    await router.push('/recipes/5')

    expect(router.currentRoute.value.path).toBe('/recipes/5')
    expect(currentUser.value).toBe('Anna')
  })

  it('does not send a logged-in user away from the login page (design D10)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(200, { username: 'Anna' }))))
    const router = guardRouter()
    await router.push('/')
    expect(currentUser.value).toBe('Anna')

    await router.push('/login')

    expect(router.currentRoute.value.path).toBe('/login')
  })
})

describe('safeNext', () => {
  it('accepts in-app addresses only', () => {
    expect(safeNext('/recipes/5')).toBe('/recipes/5')
    expect(safeNext('/?q=soup')).toBe('/?q=soup')
    expect(safeNext('//example.com')).toBe('/')
    expect(safeNext('https://example.com')).toBe('/')
    expect(safeNext(undefined)).toBe('/')
    expect(safeNext(42)).toBe('/')
  })

  // Corrections A7: the login page is no wanted page. `next=/login` would keep
  // the user on the login page with a busy button after a correct login.
  it('treats the login page as a foreign address', () => {
    expect(safeNext('/login')).toBe('/')
    expect(safeNext('/login?expired=1')).toBe('/')
    expect(safeNext('/login?next=/recipes/5')).toBe('/')
  })
})