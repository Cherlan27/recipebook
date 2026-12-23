/**
 * The shared fetch wrapper and the error classes of the API (design D8).
 *
 * `api/recipes.ts` re-exports the error classes; new API modules use this
 * client. A 401 always becomes an `UnauthenticatedError`, so views and the
 * router guard decide what an ended session means (D8).
 */

export class NotFoundError extends Error {}

export class BackendUnavailableError extends Error {}

/** Thrown on 401: the request has no valid session. */
export class UnauthenticatedError extends Error {}

/** Thrown on 422: `fields` maps the field name (last `loc` entry) to the API message (design D3). */
export class ValidationError extends Error {
  readonly fields: Record<string, string>

  constructor(fields: Record<string, string>) {
    super('The recipe has invalid fields')
    this.fields = fields
  }
}

/** Thrown on 409: the message is the `detail.message` of the API. */
export class ConflictError extends Error {}

export interface FastApiDetailItem {
  loc?: (string | number)[]
  msg?: string
}

export function isAbortError(error: unknown): boolean {
  // DOMException is not an Error instance in Node, so check the name on any object.
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: string }).name === 'AbortError'
  )
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = signal ? await fetch(url, { signal }) : await fetch(url)
  } catch (error) {
    // An aborted request is the caller's own doing, not an unreachable backend (design D7).
    if (isAbortError(error)) throw error
    throw new BackendUnavailableError('The backend is not reachable')
  }
  if (response.status === 401) throw new UnauthenticatedError('No valid session')
  // 422: the backend rejects an id that is not an integer, which also means "no such recipe".
  if (response.status === 404 || response.status === 422) {
    throw new NotFoundError(`Not found: ${url}`)
  }
  if (response.status >= 500) {
    throw new BackendUnavailableError(`The backend answered ${response.status}`)
  }
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for ${url}`)
  return response.json() as Promise<T>
}

export async function sendJson(url: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new BackendUnavailableError('The backend is not reachable')
  }
  if (response.status === 401) throw new UnauthenticatedError('No valid session')
  if (response.status >= 500) {
    throw new BackendUnavailableError(`The backend answered ${response.status}`)
  }
  return response
}

export async function fieldsFromDetail(response: Response): Promise<Record<string, string>> {
  const data = (await response.json().catch(() => null)) as { detail?: FastApiDetailItem[] } | null
  const fields: Record<string, string> = {}
  for (const item of data?.detail ?? []) {
    const field = item.loc?.[item.loc.length - 1]
    if (typeof field === 'string' && item.msg && !(field in fields)) {
      fields[field] = item.msg
    }
  }
  return fields
}

export async function messageFromDetail(response: Response): Promise<string | null> {
  const data = (await response.json().catch(() => null)) as { detail?: { message?: string } } | null
  return data?.detail?.message ?? null
}