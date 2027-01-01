import { describe, expect, it } from 'vitest'
import {
  countLines,
  emptyForm,
  fieldFromLoc,
  formFromRecipe,
  nextNumber,
  stepKids,
  toWriteBody,
  validate,
} from './recipeForm'
import type { RecipeDetail } from './api/recipes'

const recipe = (over: Partial<RecipeDetail> = {}): RecipeDetail => ({
  id: 4,
  nr: 12,
  name: 'Pasta',
  effort: null,
  time_minutes: null,
  servings: null,
  kids_favorite: null,
  ingredients: null,
  steps: null,
  tags: [],
  photo: null,
  source_url: null,
  meal_prep: false,
  created_at: '2026-10-01T10:00:00',
  updated_at: '2026-10-01T10:00:00',
  ...over,
})

describe('emptyForm', () => {
  it('has an empty name, null optional fields, empty text and no tags', () => {
    expect(emptyForm()).toEqual({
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
    })
  })
})

describe('formFromRecipe', () => {
  it('copies every editable field of the recipe, with null text as empty string', () => {
    const form = formFromRecipe(
      recipe({
        name: 'Pasta',
        effort: 2,
        time_minutes: 25,
        servings: 4,
        kids_favorite: 7,
        tags: ['Pasta', 'Quick'],
      }),
    )

    expect(form).toEqual({
      name: 'Pasta',
      effort: 2,
      time_minutes: 25,
      servings: 4,
      kids_favorite: 7,
      ingredients: '',
      steps: '',
      tags: ['Pasta', 'Quick'],
      source: '',
      meal_prep: false,
    })
  })

  it('copies the stored meal prep flag into the form', () => {
    const form = formFromRecipe(recipe({ meal_prep: true }))

    expect(form.meal_prep).toBe(true)
  })

  it('shows the stored source address in the source field', () => {
    const form = formFromRecipe(recipe({ source_url: 'https://www.example.com/soup' }))

    expect(form.source).toBe('https://www.example.com/soup')
  })

  it('keeps stored ingredients and steps text unchanged', () => {
    const form = formFromRecipe(recipe({ ingredients: '200 g Pasta', steps: 'Boil water' }))

    expect(form.ingredients).toBe('200 g Pasta')
    expect(form.steps).toBe('Boil water')
  })
})

describe('toWriteBody', () => {
  it('sends the given number and the trimmed name, empty optional fields as null and no tags', () => {
    const body = toWriteBody({ ...emptyForm(), name: '  Lentil soup  ' }, 8)

    expect(body).toEqual({
      nr: 8,
      name: 'Lentil soup',
      effort: null,
      time_minutes: null,
      servings: null,
      kids_favorite: null,
      ingredients: null,
      steps: null,
      tags: [],
      source_url: null,
      meal_prep: false,
    })
  })

  it('sends the meal prep flag as true and false', () => {
    expect(toWriteBody({ ...emptyForm(), name: 'Pasta', meal_prep: true }, 12)).toEqual(
      expect.objectContaining({ meal_prep: true }),
    )
    expect(toWriteBody({ ...emptyForm(), name: 'Pasta' }, 12)).toEqual(
      expect.objectContaining({ meal_prep: false }),
    )
  })

  it('keeps filled fields and sends empty ingredients and steps text as null', () => {
    const body = toWriteBody(
      {
        ...emptyForm(),
        name: 'Pasta',
        effort: 2,
        time_minutes: 25,
        servings: 4,
        kids_favorite: 0,
        ingredients: '200 g Pasta',
        steps: '',
        tags: ['pasta'],
      },
      12,
    )

    expect(body).toEqual({
      nr: 12,
      name: 'Pasta',
      effort: 2,
      time_minutes: 25,
      servings: 4,
      kids_favorite: 0,
      ingredients: '200 g Pasta',
      steps: null,
      tags: ['pasta'],
      source_url: null,
      meal_prep: false,
    })
  })

  it('sends the trimmed source text and a whitespace-only source as null', () => {
    expect(toWriteBody({ ...emptyForm(), name: 'Pasta', source: ' www.example.com/soup ' }, 12)).toEqual(
      expect.objectContaining({ source_url: 'www.example.com/soup' }),
    )
    expect(toWriteBody({ ...emptyForm(), name: 'Pasta', source: '   ' }, 12)).toEqual(
      expect.objectContaining({ source_url: null }),
    )
  })
})

describe('nextNumber', () => {
  it('gives the largest number + 1', () => {
    expect(nextNumber([{ nr: 1 }, { nr: 2 }, { nr: 7 }])).toBe(8)
  })

  it('gives 1 for an empty list', () => {
    expect(nextNumber([])).toBe(1)
  })
})

describe('countLines', () => {
  it('counts non-empty lines and ignores blank lines', () => {
    expect(countLines('a\n\n  \nb\n')).toBe(2)
    expect(countLines('')).toBe(0)
    expect(countLines(null)).toBe(0)
  })
})

describe('stepKids', () => {
  it('gives 1 for "+" and 0 for "−" on an empty value', () => {
    expect(stepKids(null, 1)).toBe(1)
    expect(stepKids(null, -1)).toBe(0)
  })

  it('steps a value up and down', () => {
    expect(stepKids(5, 1)).toBe(6)
    expect(stepKids(5, -1)).toBe(4)
  })

  it('stops at 0 and 10', () => {
    expect(stepKids(0, -1)).toBe(0)
    expect(stepKids(10, 1)).toBe(10)
    expect(stepKids(10, -1)).toBe(9)
    expect(stepKids(0, 1)).toBe(1)
  })
})

describe('validate', () => {
  it('has no error when the name is filled', () => {
    expect(validate({ ...emptyForm(), name: 'Lentil soup' })).toEqual({})
  })

  it('rejects an empty name and a name of only spaces', () => {
    expect(validate(emptyForm())).toEqual({ name: 'Enter a name, for example “Lentil soup”.' })
    expect(validate({ ...emptyForm(), name: '   ' })).toEqual({
      name: 'Enter a name, for example “Lentil soup”.',
    })
  })
})

describe('fieldFromLoc', () => {
  it('maps API field names to the form field ids', () => {
    expect(fieldFromLoc('time_minutes')).toBe('time')
    expect(fieldFromLoc('kids_favorite')).toBe('kids')
    expect(fieldFromLoc('name')).toBe('name')
    expect(fieldFromLoc('effort')).toBe('effort')
    expect(fieldFromLoc('servings')).toBe('servings')
    expect(fieldFromLoc('ingredients')).toBe('ingredients')
    expect(fieldFromLoc('steps')).toBe('steps')
    expect(fieldFromLoc('tags')).toBe('tags')
    expect(fieldFromLoc('source_url')).toBe('source')
  })
})