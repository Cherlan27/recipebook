import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BackendUnavailableError,
  UnauthenticatedError,
} from './client'
import { ThrottledError, fetchCurrentUser, login, logout } from './auth'

function response(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('login', () => {
  it('posts the credentials as JSON and returns the username', async () => {
    const fetchMock = vi.fn(
      (_url: string, _init?: RequestInit) => Promise.resolve(response(200, { username: 'Anna' })),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(login('anna', 'test-password-1')).resolves.toBe('Anna')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({ method: 'POST' }),
    )
    const init = fetchMock.mock.calls[0]![1] as RequestInit
    expect(JSON.parse(init.body as string)).toEqual({
      username: 'anna',
      password: 'test-password-1',
    })
  })

  it('throws UnauthenticatedError on 401', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(401, { detail: 'no' }))))

    await expect(login('anna', 'wrong')).rejects.toBeInstanceOf(UnauthenticatedError)
  })

  it('throws ThrottledError with the seconds of Retry-After on 429', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => response(429, { detail: 'slow' }, { 'Retry-After': '30' })),
    )

    const error = await login('anna', 'wrong').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ThrottledError)
    expect((error as ThrottledError).retryAfter).toBe(30)
  })

  it('throws BackendUnavailableError on a network error and on a 5xx status', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('failed'))))
    await expect(login('anna', 'pw')).rejects.toBeInstanceOf(BackendUnavailableError)

    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(503))))
    await expect(login('anna', 'pw')).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('logout', () => {
  it('posts to the logout URL', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(response(204)))
    vi.stubGlobal('fetch', fetchMock)

    await logout()

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
  })

  it('counts a 401 as logged out and resolves', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(401))))

    await expect(logout()).resolves.toBeUndefined()
  })

  it('throws BackendUnavailableError on a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('failed'))))

    await expect(logout()).rejects.toBeInstanceOf(BackendUnavailableError)
  })

  // Corrections A5: only 204 and 401 mean "logged out". A server error keeps
  // the user logged in, so it must arrive as BackendUnavailableError.
  it.each([500, 502])('throws BackendUnavailableError on a %i status', async (status) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(status))))

    await expect(logout()).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('fetchCurrentUser', () => {
  it('returns the username of the session', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(200, { username: 'Anna' }))))

    await expect(fetchCurrentUser()).resolves.toBe('Anna')
  })

  it('throws UnauthenticatedError on 401', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response(401))))

    await expect(fetchCurrentUser()).rejects.toBeInstanceOf(UnauthenticatedError)
  })

  it('throws BackendUnavailableError on a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('failed'))))

    await expect(fetchCurrentUser()).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})