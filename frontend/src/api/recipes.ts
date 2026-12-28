export interface RecipeListItem {
  id: number
  nr: number
  name: string
  effort: number | null
  time_minutes: number | null
  kids_favorite: number | null
  tags: string[]
  /** The token of the photo files, or null without a photo (ADR-17). */
  photo: string | null
  /** The dish is good to cook ahead (#50). */
  meal_prep: boolean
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
  /** Only recipes to cook ahead; the parameter knows only `true` (design D2, #50). */
  meal_prep?: boolean
}

export interface RecipeDetail extends RecipeListItem {
  servings: number | null
  ingredients: string | null
  steps: string | null
  /** The web address of the original recipe, or null without a source (#44). */
  source_url: string | null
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
  source_url: string | null
  meal_prep: boolean
}


/** The address of a photo version; `v` carries the current token so a new photo shows at once (design D5). */
export function photoUrl(
  recipe: { id: number; photo: string | null },
  size: 'large' | 'small' = 'small',
): string {
  const params = new URLSearchParams({ size })
  if (recipe.photo) params.set('v', recipe.photo)
  return `/api/recipes/${recipe.id}/photo?${params}`
}

export class PhotoRefusedError extends Error {}

/** PUT the file as the raw body; a 413, 415 or 422 becomes a PhotoRefusedError with a user text. */
export async function uploadPhoto(id: number, file: Blob): Promise<RecipeDetail> {
  const url = `/api/recipes/${id}/photo`
  const response = await sendJson(url, { method: 'PUT', body: file })
  if (response.status === 413 || response.status === 415 || response.status === 422) {
    const message =
      (await messageFromDetail(response)) ?? 'This photo could not be accepted. Choose another one.'
    throw new PhotoRefusedError(message)
  }
  if (response.status === 404) {
    throw new NotFoundError(`Not found: ${url}`)
  }
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for ${url}`)
  return response.json() as Promise<RecipeDetail>
}

/** DELETE the photo of a recipe; answering 204 also when there was no photo. */
export async function removePhoto(id: number): Promise<void> {
  const url = `/api/recipes/${id}/photo`
  const response = await sendJson(url, { method: 'DELETE' })
  if (response.status === 404) {
    throw new NotFoundError(`Not found: ${url}`)
  }
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for ${url}`)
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
  if (params.meal_prep) search.set('meal_prep', 'true')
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
