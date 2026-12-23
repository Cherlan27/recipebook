/** The plan API of the week calendar (meal-plan-api spec, design D2). */

import {
  BackendUnavailableError,
  NotFoundError,
  getJson,
  sendJson,
} from './client'

export interface PlannedRecipeEntry {
  id: number
  /** `YYYY-MM-DD`, a day without time (ADR-15). */
  date: string
  /** Null when the recipe was deleted; the entry keeps its name. */
  recipe_id: number | null
  name: string
  time_minutes: number | null
}

/** All entries of a period, both ends included, by date and insertion order. */
export function fetchPlan(from: string, to: string, signal?: AbortSignal): Promise<PlannedRecipeEntry[]> {
  const query = new URLSearchParams({ from, to })
  return getJson(`/api/plan?${query}`, signal)
}

/**
 * Plans a recipe for a day. 200 and 201 both mean the wanted state: the entry
 * is stored, whether this request or an earlier one stored it (design D2).
 */
export async function addPlanEntry(date: string, recipeId: number): Promise<PlannedRecipeEntry> {
  const response = await sendJson('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date, recipe_id: recipeId }),
  })
  if (response.status === 404) throw new NotFoundError('Not found: /api/plan')
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for /api/plan`)
  return response.json() as Promise<PlannedRecipeEntry>
}

/** Removes an entry; 404 counts as removed, the entry is gone either way. */
export async function removePlanEntry(id: number): Promise<void> {
  const response = await sendJson(`/api/plan/${id}`, { method: 'DELETE' })
  if (response.status === 404) return
  if (!response.ok) throw new Error(`Unexpected response ${response.status} for /api/plan/${id}`)
}

/** All dates the recipe is planned, ascending (design D3). */
export function fetchPlannedDates(recipeId: number): Promise<string[]> {
  return getJson(`/api/recipes/${recipeId}/planned-dates`)
}

export { BackendUnavailableError, NotFoundError, UnauthenticatedError } from './client'