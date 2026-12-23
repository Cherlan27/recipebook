/**
 * The auth state and the router guard (design D9). Module-level refs, no Pinia
 * (ADR-3): one app, one logged-in user.
 */

import { ref } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'
import { fetchCurrentUser } from './api/auth'
import { UnauthenticatedError } from './api/client'

/** The username of the session, or null while nobody is logged in. */
export const currentUser = ref<string | null>(null)

/** 'unknown' has not asked yet; 'in' and 'out' are known; 'unreachable' lets pages open. */
type AuthState = 'unknown' | 'in' | 'out' | 'unreachable'
export const authState = ref<AuthState>('unknown')

/**
 * Loads the current user once per known state; later navigations use the stored
 * state. "unreachable" is not final: the next navigation asks the backend
 * again, so the header returns when the backend is back (corrections A6).
 */
export async function ensureCurrentUser(): Promise<AuthState> {
  if (authState.value === 'in' || authState.value === 'out') return authState.value
  try {
    currentUser.value = await fetchCurrentUser()
    authState.value = 'in'
  } catch (error) {
    authState.value = error instanceof UnauthenticatedError ? 'out' : 'unreachable'
  }
  return authState.value
}

/** After a successful login (page or dialog). */
export function markLoggedIn(username: string): void {
  currentUser.value = username
  authState.value = 'in'
}

/** After a logout, however it ended. */
export function markLoggedOut(): void {
  currentUser.value = null
  authState.value = 'unknown'
}

/** Where a view sends the user when the session ended while reading (task 9.1). */
export function expiredLoginTarget(route: { fullPath: string }): {
  path: string
  query: Record<string, string>
} {
  return { path: '/login', query: { next: route.fullPath, expired: '1' } }
}

/** The wanted page of a login: only in-app addresses are accepted (design D9). */
export function safeNext(value: unknown): string {
  if (typeof value !== 'string') return '/'
  // A single "/" starts an in-app path; "//host" and "https://…" are foreign.
  if (!value.startsWith('/') || value.startsWith('//')) return '/'
  // The login page is no wanted page: after a correct login it would keep the
  // user on the login page with a busy button (corrections A7).
  if (value.split(/[?#]/)[0] === '/login') return '/'
  return value
}

/** Sends every page without a session to the login page; an unreachable backend opens the page. */
export async function authGuard(
  to: RouteLocationNormalized,
): Promise<boolean | { path: string; query: Record<string, string> } | undefined> {
  // Logged-in users are not sent away from the login page: the logout flow
  // navigates there first and needs the form's "Discard your changes?" (design D10).
  if (to.name === 'login') return true
  const state = await ensureCurrentUser()
  if (state === 'out') return { path: '/login', query: { next: to.fullPath } }
  return true
}