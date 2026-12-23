export interface RecipeListItem {
  id: number
  nr: number
  name: string
  effort: number | null
  time_minutes: number | null
  kids_favorite: number | null
  tags: string[]
}

/** The list answer: the matching recipes and the count of all recipes (ADR-12). */
export interface RecipeList {
  items: RecipeListItem[]
  total: number
}

/** One stored tag with the number of recipes that carry it (`GET /api/tags`). */
export interface TagUse {
  name: string
  recipes: number
}

/** Filter parameters of the list; ranges are `lower-upper` strings with an optional empty upper (ADR-12). */
export interface RecipeListParams {
  q?: string
  tags?: string[]
  time?: string
  effort?: string
  kids?: string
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


export {
  BackendUnavailableError,
  ConflictError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from './client'

import {
  ConflictError,
  NotFoundError,
  ValidationError,
  fieldsFromDetail,
  getJson,
  messageFromDetail,
  sendJson,
} from './client'

function buildListUrl(params?: RecipeListParams): string {
  if (!params) return '/api/recipes'
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  for (const tag of params.tags ?? []) search.append('tags', tag)
  if (params.time) search.set('time', params.time)
  if (params.effort) search.set('effort', params.effort)
  if (params.kids) search.set('kids', params.kids)
  const query = search.toString()
  return query ? `/api/recipes?${query}` : '/api/recipes'
}

export function fetchRecipes(params?: RecipeListParams, signal?: AbortSignal): Promise<RecipeList> {
  return getJson(buildListUrl(params), signal)
}

export function fetchTags(): Promise<TagUse[]> {
  return getJson('/api/tags')
}

export function fetchRecipe(id: number): Promise<RecipeDetail> {
  return getJson(`/api/recipes/${id}`)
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
