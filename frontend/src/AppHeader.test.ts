import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mountWithPrimeVue } from './test/mountWithPrimeVue'
import App from './App.vue'
import { routes } from './router'
import { currentUser, markLoggedOut } from './auth'

function response(status: number, body?: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

const recipe = {
  id: 1,
  nr: 1,
  name: 'Soup',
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

interface StubResponse {
  ok: boolean
  status: number
  json: () => Promise<unknown>
}

/** Stubs the recipe API; returns the fetch mock so tests can watch the logout call. */
function stubApi(logout?: () => Promise<StubResponse>) {
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/auth/logout') {
      return logout ? logout() : Promise.resolve(response(204))
    }
    if (url.startsWith('/api/tags')) return Promise.resolve(response(200, []))
    if (/^\/api\/recipes\/\d+$/.test(url)) return Promise.resolve(response(200, recipe))
    if (url.startsWith('/api/recipes')) return Promise.resolve(response(200, { items: [], total: 0 }))
    return Promise.resolve(response(404))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountApp(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const wrapper = mountWithPrimeVue(App, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

afterEach(() => {
  vi.unstubAllGlobals()
  markLoggedOut()
})

describe('AppHeader (task 8.1)', () => {
  it.each([
    ['/', 'the overview'],
    ['/recipes/1', 'a recipe'],
    ['/recipes/1/edit', 'the form'],
  ])('shows brand, username and Log out on %s (%s)', async (path) => {
    currentUser.value = 'Anna'
    const { wrapper } = await mountApp(path)

    const header = wrapper.get('header.app-header')
    expect(header.text()).toContain('Recipebook')
    expect(header.text()).toContain('Anna')
    expect(header.text()).toContain('Log out')
    expect(header.get('.account-name').attributes('title')).toBe('Anna')
    expect(header.get('a.brand').attributes('href')).toBe('/')
  })

  it.each([
    ['/', 'Recipes'],
    ['/recipes/1', 'Recipes'],
    ['/recipes/1/edit', 'Recipes'],
    ['/calendar', 'Calendar'],
  ])('marks %s as the %s area with aria-current', async (path, area) => {
    currentUser.value = 'Anna'
    stubApi()
    const { wrapper } = await mountApp(path)

    const nav = wrapper.get('header.app-header nav.main-nav')
    const links = nav.findAll('a')
    expect(links.map((link) => link.text())).toEqual(['Recipes', 'Calendar'])
    const current = links.filter((link) => link.attributes('aria-current') !== undefined)
    expect(current).toHaveLength(1)
    expect(current[0]!.text()).toBe(area)
  })

  it('shows no header on the login page and while nobody is logged in', async () => {
    const loggedIn = await mountApp('/login')
    expect(loggedIn.wrapper.find('header').exists()).toBe(false)
    loggedIn.wrapper.unmount()

    currentUser.value = null
    const guest = await mountApp('/')
    expect(guest.wrapper.find('header').exists()).toBe(false)
  })
})

describe('main navigation (issue #33)', () => {
  it('opens the calendar and the overview between the areas', async () => {
    currentUser.value = 'Anna'
    stubApi()
    const { wrapper, router } = await mountApp('/')

    await wrapper.get('nav.main-nav a[href="/calendar"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/calendar')
    expect(wrapper.get('nav.main-nav a[aria-current]').text()).toBe('Calendar')

    await wrapper.get('nav.main-nav a[href="/"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    expect(wrapper.get('nav.main-nav a[aria-current]').text()).toBe('Recipes')
  })

  it('keeps the form with its input when "Keep editing" stops the navigation', async () => {
    currentUser.value = 'Anna'
    stubApi()
    const { wrapper, router } = await mountApp('/recipes/1/edit')

    await wrapper.get('#name').setValue('Soup with bread')
    await wrapper.get('nav.main-nav a[href="/calendar"]').trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Discard your changes?')
    const keep = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Keep editing'))
    expect(keep).toBeDefined()
    ;(keep as HTMLButtonElement).click()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/recipes/1/edit')
    expect((wrapper.get('#name').element as HTMLInputElement).value).toBe('Soup with bread')
  })
})

describe('logout (task 8.2, design D10)', () => {
  it('ends the session, shows the login page and removes the header', async () => {
    currentUser.value = 'Anna'
    const fetchMock = stubApi()
    const { wrapper, router } = await mountApp('/')

    await wrapper.get('button.logout').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    expect(router.currentRoute.value.path).toBe('/login')
    expect(currentUser.value).toBe(null)
    expect(wrapper.find('header').exists()).toBe(false)
  })

  it('counts a 401 on logout as logged out', async () => {
    currentUser.value = 'Anna'
    stubApi(() => Promise.resolve(response(401)))
    const { wrapper, router } = await mountApp('/')

    await wrapper.get('button.logout').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/login')
    expect(currentUser.value).toBe(null)
  })

  it('keeps the form when the user chooses "Keep editing" and sends no logout', async () => {
    currentUser.value = 'Anna'
    const fetchMock = stubApi()
    const { wrapper, router } = await mountApp('/recipes/1/edit')

    await wrapper.get('#name').setValue('Soup with bread')
    await wrapper.get('button.logout').trigger('click')
    await flushPromises()

    // The "Discard your changes?" question appears; "Keep editing" stops the logout.
    expect(document.body.textContent).toContain('Discard your changes?')
    const keep = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Keep editing'))
    expect(keep).toBeDefined()
    ;(keep as HTMLButtonElement).click()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/recipes/1/edit')
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/auth/logout')).toBe(false)
    expect((wrapper.get('#name').element as HTMLInputElement).value).toBe('Soup with bread')
  })

  it('goes back and says the logout failed when the backend does not answer', async () => {
    currentUser.value = 'Anna'
    stubApi(() => Promise.reject(new TypeError('failed')))
    const { wrapper, router } = await mountApp('/')

    await wrapper.get('button.logout').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/')
    expect(document.body.textContent).toContain('Logout failed.')
    expect(currentUser.value).toBe('Anna')
    expect(wrapper.get('header.app-header').text()).toContain('Anna')
  })

  // A server error must not claim "logged out" although the
  // session still works. The user goes back, sees the failure and stays logged in.
  it.each([500, 502])(
    'goes back and stays logged in when the server answers %i on logout',
    async (status) => {
      currentUser.value = 'Anna'
      stubApi(() => Promise.resolve(response(status)))
      const { wrapper, router } = await mountApp('/')

      await wrapper.get('button.logout').trigger('click')
      await flushPromises()

      expect(router.currentRoute.value.path).toBe('/')
      expect(document.body.textContent).toContain('Logout failed.')
      expect(currentUser.value).toBe('Anna')
      expect(wrapper.get('header.app-header').text()).toContain('Anna')
    },
  )
})