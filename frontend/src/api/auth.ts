/**
 * The auth API (design D8): login with the wait time of a 429, logout and the
 * current user. The cookie travels with the browser, fetch sends it same-origin.
 */

import {
  BackendUnavailableError,
  UnauthenticatedError,
  getJson,
} from './client'

/** Thrown on 429: further logins must wait `retryAfter` seconds (design D5). */
export class ThrottledError extends Error {
  readonly retryAfter: number

  constructor(retryAfter: number) {
    super('Too many failed attempts')
    this.retryAfter = retryAfter
  }
}

export async function login(username: string, password: string): Promise<string> {
  let response: Response
  try {
    response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
  } catch {
    throw new BackendUnavailableError('The backend is not reachable')
  }
  if (response.status === 401) throw new UnauthenticatedError('The username or password is wrong')
  if (response.status === 429) {
    const seconds = Number(response.headers.get('Retry-After'))
    throw new ThrottledError(Number.isFinite(seconds) && seconds > 0 ? seconds : 30)
  }
  if (response.status >= 500) {
    throw new BackendUnavailableError(`The backend answered ${response.status}`)
  }
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for /api/auth/login`)
  const data = (await response.json()) as { username: string }
  return data.username
}

export async function logout(): Promise<void> {
  let response: Response
  try {
    response = await fetch('/api/auth/logout', { method: 'POST' })
  } catch {
    throw new BackendUnavailableError('The backend is not reachable')
  }
  // Only 204 and 401 mean "logged out": 401 because the session is already
  // gone (task 8.2). Every other answer, a server error included, keeps the
  // user logged in, so it becomes a BackendUnavailableError (corrections A5).
  if (response.status !== 204 && response.status !== 401) {
    throw new BackendUnavailableError(`The backend answered ${response.status} for /api/auth/logout`)
  }
}

export async function fetchCurrentUser(): Promise<string> {
  const data = await getJson<{ username: string }>('/api/auth/me')
  return data.username
}