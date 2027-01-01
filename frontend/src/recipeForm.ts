import { toLines } from './toLines'
import type { RecipeDetail, RecipeWrite } from './api/recipes'

/** The editable fields of the form; the recipe number is not part of it (design D2). */
export interface RecipeForm {
  name: string
  effort: number | null
  time_minutes: number | null
  servings: number | null
  kids_favorite: number | null
  ingredients: string
  steps: string
  tags: string[]
  /** The source text as typed; empty when there is none (#44, design D1). */
  source: string
  /** The dish is good to cook ahead (#50); "no" and "not set" are the same. */
  meal_prep: boolean
}

/** The form rules as pure functions; the view only binds them (design D2). */

export function emptyForm(): RecipeForm {
  return {
    name: '',
    effort: null,
    time_minutes: null,
    servings: null,
    kids_favorite: null,
    ingredients: '',
    steps: '',
    tags: [],
    source: '',
    meal_prep: false,
  }
}

export function formFromRecipe(detail: RecipeDetail): RecipeForm {
  return {
    name: detail.name,
    effort: detail.effort,
    time_minutes: detail.time_minutes,
    servings: detail.servings,
    kids_favorite: detail.kids_favorite,
    ingredients: detail.ingredients ?? '',
    steps: detail.steps ?? '',
    tags: [...detail.tags],
    source: detail.source_url ?? '',
    meal_prep: detail.meal_prep,
  }
}

export function toWriteBody(form: RecipeForm, nr: number): RecipeWrite {
  const source = form.source.trim()
  return {
    nr,
    name: form.name.trim(),
    effort: form.effort,
    time_minutes: form.time_minutes,
    servings: form.servings,
    kids_favorite: form.kids_favorite,
    ingredients: form.ingredients === '' ? null : form.ingredients,
    steps: form.steps === '' ? null : form.steps,
    tags: [...form.tags],
    // The trimmed text, or null when the field is empty; the server checks it (design D1).
    source_url: source === '' ? null : source,
    meal_prep: form.meal_prep,
  }
}

/** The number a new recipe gets: the largest existing number + 1, or 1 (design D4). */
export function nextNumber(recipes: { nr: number }[]): number {
  return recipes.reduce((largest, item) => Math.max(largest, item.nr), 0) + 1
}

/** Counts the non-empty lines of a text area (design D8). */
export function countLines(text: string | null): number {
  return toLines(text).length
}

/** Kids' favorite after "+" (delta 1) or "−" (delta -1); stops at 0 and 10 (design D8). */
export function stepKids(value: number | null, delta: number): number {
  if (value === null) return delta > 0 ? 1 : 0
  return Math.min(10, Math.max(0, value + delta))
}

const NAME_ERROR = 'Enter a name, for example “Lentil soup”.'

/** Browser-side check before sending; only the name is required (design D2). */
export function validate(form: RecipeForm): Record<string, string> {
  const errors: Record<string, string> = {}
  if (form.name.trim() === '') errors.name = NAME_ERROR
  return errors
}

/** Maps the API field name (`loc[-1]` of a 422) to the form field id (design D2). */
export function fieldFromLoc(loc: string): string {
  switch (loc) {
    case 'time_minutes':
      return 'time'
    case 'kids_favorite':
      return 'kids'
    case 'source_url':
      return 'source'
    default:
      return loc
  }
}