/**
 * An ended session while reading (login-ui spec, task 9.1): the login page
 * appears with the "Please log in again" notice and the wanted page follows
 * the login. A delete is not repeated automatically.
 */
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { RouterView, createMemoryHistory, createRouter } from 'vue-router'
import ConfirmationEventBus from 'primevue/confirmationeventbus'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import { pressDelete } from '../test/pressDelete'
import { routes } from '../router'

function response(status: number, body?: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

const recipe = {
  id: 5,
  nr: 12,
  name: 'Bread',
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

/** Handlers keyed by "METHOD url"; everything else answers 404. */
function stubApi(handlers: Record<string, { ok: boolean; status: number; json?: () => Promise<unknown> }>) {
  const fetchMock = vi.fn((url: string, init?: { method?: string }) => {
    const handler = handlers[`${init?.method ?? 'GET'} ${url}`]
    if (handler === undefined) return Promise.resolve(response(404))
    return Promise.resolve(handler as Response)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountAt(path: string) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      media: '',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })),
  )
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const wrapper = mountWithPrimeVue(RouterView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

function lastConfirmOptions(confirmSpy: Mock): Record<string, unknown> {
  const calls = confirmSpy.mock.calls.filter((call) => call[0] === 'confirm')
  return calls[calls.length - 1]![1] as Record<string, unknown>
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('session expired on a page', () => {
  it('sends the overview to the login page with the notice and the wanted page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(url.startsWith('/api/tags') ? response(200, []) : response(401)),
      ),
    )

    const { router } = await mountAt('/')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/')
    expect(router.currentRoute.value.query.expired).toBe('1')
  })

  it('sends the detail view to the login page with its address', async () => {
    stubApi({ 'GET /api/recipes/5': { ok: false, status: 401 } })

    const { router } = await mountAt('/recipes/5')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/recipes/5')
    expect(router.currentRoute.value.query.expired).toBe('1')
  })

  it('sends the loading of the form to the login page with its address', async () => {
    stubApi({ 'GET /api/recipes/5': { ok: false, status: 401 } })

    const { router } = await mountAt('/recipes/5/edit')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/recipes/5/edit')
    expect(router.currentRoute.value.query.expired).toBe('1')
  })
})

describe('session expired on delete', () => {
  it('goes to the login page and does not repeat the delete', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes/5': { ok: true, status: 200, json: () => Promise.resolve(recipe) },
      'DELETE /api/recipes/5': { ok: false, status: 401 },
    })
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')

    const { wrapper, router } = await mountAt('/recipes/5')
    await pressDelete(wrapper)

    const options = lastConfirmOptions(confirmSpy)
    await (options!['accept'] as () => Promise<void>)()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.next).toBe('/recipes/5')
    expect(router.currentRoute.value.query.expired).toBe('1')
    // The delete happened once and is not repeated (spec login-ui).
    const deletes = fetchMock.mock.calls.filter(
      ([url, init]) => url === '/api/recipes/5' && (init as { method?: string } | undefined)?.method === 'DELETE',
    )
    expect(deletes).toHaveLength(1)
  })
})