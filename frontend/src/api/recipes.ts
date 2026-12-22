export interface RecipeListItem {
  id: number
  nr: number
  name: string
  effort: number | null
  time_minutes: number | null
  kids_favorite: number | null
  tags: string[]
}

export interface RecipeDetail extends RecipeListItem {
  servings: number | null
  ingredients: string | null
  steps: string | null
  created_at: string
  updated_at: string
}

export interface RecipeWrite {
  nr: number
  name: string
  effort: number | null
  time_minutes: number | null
  servings: number | null
  kids_favorite: number | null
  ingredients: string | null
  steps: string | null
  tags: string[]
}

export class NotFoundError extends Error {}

export class BackendUnavailableError extends Error {}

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

interface FastApiDetailItem {
  loc?: (string | number)[]
  msg?: string
}

async function getJson<T>(url: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(url)
  } catch {
    throw new BackendUnavailableError('The backend is not reachable')
  }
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

export function fetchRecipes(): Promise<RecipeListItem[]> {
  return getJson('/api/recipes')
}

export function fetchRecipe(id: number): Promise<RecipeDetail> {
  return getJson(`/api/recipes/${id}`)
}

async function sendJson(url: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new BackendUnavailableError('The backend is not reachable')
  }
  if (response.status >= 500) {
    throw new BackendUnavailableError(`The backend answered ${response.status}`)
  }
  return response
}

async function fieldsFromDetail(response: Response): Promise<Record<string, string>> {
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

async function messageFromDetail(response: Response): Promise<string | null> {
  const data = (await response.json().catch(() => null)) as { detail?: { message?: string } } | null
  return data?.detail?.message ?? null
}

async function sendWrite(url: string, method: string, body: RecipeWrite): Promise<RecipeDetail> {
  const response = await sendJson(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (response.status === 422) {
    throw new ValidationError(await fieldsFromDetail(response))
  }
  if (response.status === 409) {
    throw new ConflictError(
      (await messageFromDetail(response)) ?? `The server rejected the request: ${url}`,
    )
  }
  if (response.status === 404) {
    throw new NotFoundError(`Not found: ${url}`)
  }
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for ${url}`)
  return response.json() as Promise<RecipeDetail>
}

export function createRecipe(body: RecipeWrite): Promise<RecipeDetail> {
  return sendWrite('/api/recipes', 'POST', body)
}

export function replaceRecipe(id: number, body: RecipeWrite): Promise<RecipeDetail> {
  return sendWrite(`/api/recipes/${id}`, 'PUT', body)
}

export async function deleteRecipe(id: number): Promise<void> {
  const response = await sendJson(`/api/recipes/${id}`, { method: 'DELETE' })
  if (response.status === 404) {
    throw new NotFoundError(`Not found: /api/recipes/${id}`)
  }
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for /api/recipes/${id}`)
}
