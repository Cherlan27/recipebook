import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BackendUnavailableError,
  UnauthenticatedError,
  addPlanEntry,
  fetchPlan,
  fetchPlannedDates,
  removePlanEntry,
} from './plan'

function stubFetch(response: Partial<Response> | Error) {
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response as Response),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchPlan', () => {
  it('requests the period and returns the entries', async () => {
    const entries = [{ id: 1, date: '2026-12-21', recipe_id: 1, name: 'Curry', time_minutes: 40 }]
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve(entries) })

    await expect(fetchPlan('2026-12-21', '2026-12-27')).resolves.toEqual(entries)
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/plan?from=2026-12-21&to=2026-12-27')
  })

  it('passes the abort signal to fetch', async () => {
    const controller = new AbortController()
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve([]) })

    await fetchPlan('2026-12-21', '2026-12-27', controller.signal)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/plan?from=2026-12-21&to=2026-12-27',
      expect.objectContaining({ signal: controller.signal }),
    )
  })

  it('throws UnauthenticatedError on 401 and BackendUnavailableError when unreachable', async () => {
    stubFetch({ ok: false, status: 401 })
    await expect(fetchPlan('2026-12-21', '2026-12-27')).rejects.toBeInstanceOf(UnauthenticatedError)

    stubFetch(new TypeError('Failed to fetch'))
    await expect(fetchPlan('2026-12-21', '2026-12-27')).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('addPlanEntry', () => {
  it('posts date and recipe and returns the stored entry', async () => {
    const entry = { id: 3, date: '2026-12-24', recipe_id: 7, name: 'Curry', time_minutes: 40 }
    const fetchMock = stubFetch({ ok: true, status: 201, json: () => Promise.resolve(entry) })

    await expect(addPlanEntry('2026-12-24', 7)).resolves.toEqual(entry)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/plan',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ date: '2026-12-24', recipe_id: 7 }),
      }),
    )
  })

  it('accepts 200 as well, the entry already existed', async () => {
    const entry = { id: 3, date: '2026-12-24', recipe_id: 7, name: 'Curry', time_minutes: 40 }
    stubFetch({ ok: true, status: 200, json: () => Promise.resolve(entry) })

    await expect(addPlanEntry('2026-12-24', 7)).resolves.toEqual(entry)
  })
})

describe('removePlanEntry', () => {
  it('sends DELETE for the entry', async () => {
    const fetchMock = stubFetch({ ok: true, status: 204 })

    await expect(removePlanEntry(5)).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/plan/5', expect.objectContaining({ method: 'DELETE' }))
  })

  it('counts 404 as removed', async () => {
    stubFetch({ ok: false, status: 404 })

    await expect(removePlanEntry(5)).resolves.toBeUndefined()
  })

  it('throws on other failures', async () => {
    stubFetch({ ok: false, status: 500 })
    await expect(removePlanEntry(5)).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('fetchPlannedDates', () => {
  it('requests the dates of one recipe', async () => {
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve(['2026-12-03']) })

    await expect(fetchPlannedDates(4)).resolves.toEqual(['2026-12-03'])
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes/4/planned-dates')
  })
})