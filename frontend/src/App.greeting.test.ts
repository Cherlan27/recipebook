import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mountWithPrimeVue } from './test/mountWithPrimeVue'
import App from './App.vue'
import { routes } from './router'
import { authGuard, markLoggedIn, markLoggedOut } from './auth'

// christmas-greeting spec: when the greeting appears. Every `load` stands for a
// new load of the app: a new app instance and an unknown session.

let backend: 'in' | 'out' | 'unreachable'
let wrapper: VueWrapper | undefined

const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: () => Promise.resolve(body) })

beforeEach(() => {
  backend = 'in'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 24, 12))
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (backend === 'unreachable') return Promise.reject(new TypeError('no answer'))
      if (url === '/api/auth/me') {
        return Promise.resolve(backend === 'in' ? answer(200, { username: 'Anna' }) : answer(401, {}))
      }
      if (url === '/api/recipes/5') return Promise.resolve(answer(200, { id: 5, name: 'Soup', tags: [] }))
      if (url.startsWith('/api/recipes/5/')) return Promise.resolve(answer(200, { dates: [] }))
      return Promise.resolve(answer(200, url.startsWith('/api/tags') ? [] : { items: [], total: 0 }))
    }),
  )
})

function close() {
  wrapper?.unmount()
  wrapper = undefined
  markLoggedOut()
}

afterEach(() => {
  close()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

async function load(path = '/') {
  close()
  const router = createRouter({ history: createMemoryHistory(), routes })
  router.beforeEach(authGuard)
  wrapper = mountWithPrimeVue(App, { global: { plugins: [router] } })
  await router.push(path)
  await flushPromises()
  return router
}

const greeted = () => wrapper!.find('dialog.greeting').exists()

async function go(router: Awaited<ReturnType<typeof load>>, path: string) {
  await router.push(path)
  await flushPromises()
}

async function closeGreeting() {
  await wrapper!.get('.greeting-continue').trigger('click')
}

describe('the greeting in the app', () => {
  it('appears above the first page on a Christmas day', async () => {
    await load()
    expect(greeted()).toBe(true)
  })

  it('does not appear on another day', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 12))
    await load()
    expect(greeted()).toBe(false)
  })

  it('appears again when the app is loaded again', async () => {
    await load()
    await closeGreeting()
    expect(greeted()).toBe(false)

    await load()
    expect(greeted()).toBe(true)
  })

  it('waits for the login and then appears above the wanted page', async () => {
    backend = 'out'
    const router = await load('/recipes/5')
    expect(router.currentRoute.value.name).toBe('login')
    expect(greeted()).toBe(false)

    backend = 'in'
    markLoggedIn('Anna')
    await go(router, '/recipes/5')
    expect(greeted()).toBe(true)
  })

  it('stays closed on other pages and after a new login', async () => {
    const router = await load()
    await closeGreeting()

    await go(router, '/recipes/new')
    expect(greeted()).toBe(false)

    markLoggedOut()
    await go(router, '/login')
    markLoggedIn('Anna')
    await go(router, '/')
    expect(greeted()).toBe(false)
  })

  it('is not shown above the login page', async () => {
    const router = await load()
    await go(router, '/login')
    expect(greeted()).toBe(false)
  })

  it('does not appear when Christmas starts while the app is open', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59))
    const router = await load()

    vi.setSystemTime(new Date(2026, 11, 24, 0, 1))
    await go(router, '/recipes/new')
    expect(greeted()).toBe(false)
  })

  it('stays away for the rest of the day after "Don\'t show again today"', async () => {
    await load()
    await wrapper!.get('.greeting-mute').trigger('click')
    expect(greeted()).toBe(false)

    vi.setSystemTime(new Date(2026, 11, 24, 23, 59))
    await load()
    expect(greeted()).toBe(false)
  })

  it('appears again on the next day', async () => {
    await load()
    await wrapper!.get('.greeting-mute').trigger('click')

    vi.setSystemTime(new Date(2026, 11, 25, 0, 0))
    await load()
    expect(greeted()).toBe(true)
  })

  it('works without the browser storage', async () => {
    const fail = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail, clear: () => undefined })
    await load()
    expect(greeted()).toBe(true)

    await wrapper!.get('.greeting-mute').trigger('click')
    expect(greeted()).toBe(false)
  })

  it('does not appear when the backend was unreachable at the start', async () => {
    backend = 'unreachable'
    const router = await load()
    expect(greeted()).toBe(false)

    backend = 'in'
    await go(router, '/recipes/new')
    expect(greeted()).toBe(false)
  })
})
