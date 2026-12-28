import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BackendUnavailableError,
  ConflictError,
  NotFoundError,
  PhotoRefusedError,
  UnauthenticatedError,
  ValidationError,
  createRecipe,
  deleteRecipe,
  fetchRecipe,
  fetchRecipes,
  fetchTags,
  photoUrl,
  removePhoto,
  replaceRecipe,
  uploadPhoto,
  type RecipeWrite,
} from './recipes'

function stubFetch(response: Partial<Response> | Error) {
  const fetchMock = vi.fn(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response as Response),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchRecipes', () => {
  it('requests the relative list URL and returns the parsed envelope', async () => {
    const list = { items: [{ id: 1, nr: 3, name: 'Soup' }], total: 7 }
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve(list) })

    await expect(fetchRecipes()).resolves.toEqual(list)
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes')
  })

  it('builds q, repeated tags and the range parameters into the URL', async () => {
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve({ items: [], total: 0 }) })

    await fetchRecipes({ q: 'soup', tags: ['main', 'pasta'], time: '15-60', effort: '1-2', kids: '5-10' })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/recipes?q=soup&tags=main&tags=pasta&time=15-60&effort=1-2&kids=5-10',
    )
  })

  it('builds the meal prep parameter into the URL only when it is true', async () => {
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve({ items: [], total: 0 }) })

    await fetchRecipes({ meal_prep: true })
    expect(fetchMock).toHaveBeenLastCalledWith('/api/recipes?meal_prep=true')

    await fetchRecipes({ meal_prep: false })
    expect(fetchMock).toHaveBeenLastCalledWith('/api/recipes')
  })

  it('sends no query for empty params', async () => {
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve({ items: [], total: 0 }) })

    await fetchRecipes({ q: '', tags: [] })

    expect(fetchMock).toHaveBeenCalledWith('/api/recipes')
  })

  it('passes the abort signal to fetch', async () => {
    const controller = new AbortController()
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve({ items: [], total: 0 }) })

    await fetchRecipes(undefined, controller.signal)

    expect(fetchMock).toHaveBeenCalledWith('/api/recipes', { signal: controller.signal })
  })

  it('rejects with the abort error, not BackendUnavailableError, when the request is aborted', async () => {
    const controller = new AbortController()
    const abortError = new DOMException('This operation was aborted', 'AbortError')
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(abortError)))

    const error = await fetchRecipes(undefined, controller.signal).catch((caught) => caught)

    expect(error).toBe(abortError)
    expect(error).not.toBeInstanceOf(BackendUnavailableError)
  })

  it('throws BackendUnavailableError on a network error', async () => {
    stubFetch(new TypeError('Failed to fetch'))

    await expect(fetchRecipes()).rejects.toBeInstanceOf(BackendUnavailableError)
  })

  it('throws BackendUnavailableError on a 5xx status', async () => {
    stubFetch({ ok: false, status: 503 })

    await expect(fetchRecipes()).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('fetchTags', () => {
  it('requests the tag list URL and returns the parsed tags', async () => {
    const tags = [
      { name: 'main', recipes: 4 },
      { name: 'Pasta', recipes: 2 },
    ]
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve(tags) })

    await expect(fetchTags()).resolves.toEqual(tags)
    expect(fetchMock).toHaveBeenCalledWith('/api/tags')
  })

  it('throws BackendUnavailableError on a network error', async () => {
    stubFetch(new TypeError('Failed to fetch'))

    await expect(fetchTags()).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('fetchRecipe', () => {
  it('requests the relative detail URL and returns the parsed recipe', async () => {
    const recipe = { id: 5, nr: 12, name: 'Pasta' }
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve(recipe) })

    await expect(fetchRecipe(5)).resolves.toEqual(recipe)
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes/5')
  })

  it('throws NotFoundError on 404', async () => {
    stubFetch({ ok: false, status: 404 })

    await expect(fetchRecipe(999)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('throws BackendUnavailableError on a network error', async () => {
    stubFetch(new TypeError('Failed to fetch'))

    await expect(fetchRecipe(5)).rejects.toBeInstanceOf(BackendUnavailableError)
  })

  it('throws BackendUnavailableError on a 5xx status', async () => {
    stubFetch({ ok: false, status: 500 })

    await expect(fetchRecipe(5)).rejects.toBeInstanceOf(BackendUnavailableError)
  })
  it('throws NotFoundError on 422, which the backend answers for an invalid id', async () => {
    stubFetch({ ok: false, status: 422 })

    await expect(fetchRecipe(5)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('does not report another 4xx status as an unreachable backend', async () => {
    stubFetch({ ok: false, status: 400 })

    const error = await fetchRecipe(5).catch((caught) => caught)

    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(BackendUnavailableError)
  })
})

const writeBody: RecipeWrite = {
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
}

describe('createRecipe', () => {
  it('posts the write body as JSON to the list URL and returns the created recipe', async () => {
    const created = { id: 9, ...writeBody }
    const fetchMock = stubFetch({ ok: true, status: 201, json: () => Promise.resolve(created) })

    await expect(createRecipe(writeBody)).resolves.toEqual(created)
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(writeBody),
    })
  })

  it('throws ValidationError with a field-to-message map on 422, keyed by the last loc entry', async () => {
    stubFetch({
      ok: false,
      status: 422,
      json: () =>
        Promise.resolve({
          detail: [
            { loc: ['body', 'time_minutes'], msg: 'Time must be 0 or more.' },
            { loc: ['body', 'name'], msg: 'Name must not be empty.' },
          ],
        }),
    })

    const error = await createRecipe(writeBody).catch((caught) => caught)

    expect(error).toBeInstanceOf(ValidationError)
    expect(error.fields).toEqual({
      time_minutes: 'Time must be 0 or more.',
      name: 'Name must not be empty.',
    })
  })

  it('throws ConflictError on 409 with the message of the API', async () => {
    stubFetch({
      ok: false,
      status: 409,
      json: () =>
        Promise.resolve({ detail: { message: 'Number 8 is already used by "Soup".' } }),
    })

    const error = await createRecipe(writeBody).catch((caught) => caught)

    expect(error).toBeInstanceOf(ConflictError)
    expect(error.message).toBe('Number 8 is already used by "Soup".')
  })

  it('throws BackendUnavailableError on a network error and on a 5xx status', async () => {
    stubFetch(new TypeError('Failed to fetch'))
    await expect(createRecipe(writeBody)).rejects.toBeInstanceOf(BackendUnavailableError)

    stubFetch({ ok: false, status: 500 })
    await expect(createRecipe(writeBody)).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('replaceRecipe', () => {
  it('puts the write body as JSON to the recipe URL and returns the replaced recipe', async () => {
    const replaced = { id: 4, ...writeBody, nr: 12 }
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve(replaced) })

    await expect(replaceRecipe(4, { ...writeBody, nr: 12 })).resolves.toEqual(replaced)
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes/4', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...writeBody, nr: 12 }),
    })
  })

  it('throws NotFoundError on 404 and ValidationError on 422', async () => {
    stubFetch({ ok: false, status: 404 })
    await expect(replaceRecipe(999, writeBody)).rejects.toBeInstanceOf(NotFoundError)

    stubFetch({
      ok: false,
      status: 422,
      json: () =>
        Promise.resolve({ detail: [{ loc: ['body', 'effort'], msg: 'Input should be greater than 0' }] }),
    })
    const error = await replaceRecipe(4, writeBody).catch((caught) => caught)
    expect(error).toBeInstanceOf(ValidationError)
    expect(error.fields).toEqual({ effort: 'Input should be greater than 0' })
  })
})

describe('deleteRecipe', () => {
  it('sends DELETE to the recipe URL and resolves on 204', async () => {
    const fetchMock = stubFetch({ ok: true, status: 204 })

    await expect(deleteRecipe(5)).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes/5', { method: 'DELETE' })
  })

  it('throws NotFoundError on 404', async () => {
    stubFetch({ ok: false, status: 404 })

    await expect(deleteRecipe(999)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('throws BackendUnavailableError on a network error and on a 5xx status', async () => {
    stubFetch(new TypeError('Failed to fetch'))
    await expect(deleteRecipe(5)).rejects.toBeInstanceOf(BackendUnavailableError)

    stubFetch({ ok: false, status: 502 })
    await expect(deleteRecipe(5)).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('photoUrl', () => {
  it('builds the address with the size and the current token', () => {
    expect(photoUrl({ id: 5, photo: 'tok123' }, 'small')).toBe(
      '/api/recipes/5/photo?size=small&v=tok123',
    )
    expect(photoUrl({ id: 5, photo: 'tok123' })).toBe('/api/recipes/5/photo?size=small&v=tok123')
  })

  it('leaves out the token of a recipe without a photo', () => {
    expect(photoUrl({ id: 5, photo: null }, 'large')).toBe('/api/recipes/5/photo?size=large')
  })
})

describe('uploadPhoto', () => {
  const file = new File([new Uint8Array([1, 2, 3])], 'photo.jpg', { type: 'image/jpeg' })

  it('puts the file as the body of the photo URL and returns the recipe', async () => {
    const detail = { id: 5, nr: 1, name: 'Soup', photo: 'tok' }
    const fetchMock = stubFetch({ ok: true, status: 200, json: () => Promise.resolve(detail) })

    await expect(uploadPhoto(5, file)).resolves.toEqual(detail)
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes/5/photo', { method: 'PUT', body: file })
  })

  it.each([413, 415, 422])('throws PhotoRefusedError with the API message on %i', async (status) => {
    stubFetch({
      ok: false,
      status,
      json: () => Promise.resolve({ detail: { message: 'The photo is too large.' } }),
    })

    const error = await uploadPhoto(5, file).catch((caught) => caught)

    expect(error).toBeInstanceOf(PhotoRefusedError)
    expect(error.message).toBe('The photo is too large.')
  })

  it('throws PhotoRefusedError with the fallback message when the answer has no JSON', async () => {
    // The proxy (Caddy) answers a body above its limit with 413 and no JSON.
    stubFetch({
      ok: false,
      status: 413,
      json: () => Promise.reject(new SyntaxError('Unexpected token < in JSON at position 0')),
    })

    const error = await uploadPhoto(5, file).catch((caught) => caught)

    expect(error).toBeInstanceOf(PhotoRefusedError)
    expect(error.message).toBe('This photo could not be accepted. Choose another one.')
  })

  it('throws NotFoundError on 404 and UnauthenticatedError on 401', async () => {
    stubFetch({ ok: false, status: 404 })
    await expect(uploadPhoto(999, file)).rejects.toBeInstanceOf(NotFoundError)

    stubFetch({ ok: false, status: 401 })
    await expect(uploadPhoto(5, file)).rejects.toBeInstanceOf(UnauthenticatedError)
  })

  it('throws BackendUnavailableError on a network error and on a 5xx status', async () => {
    stubFetch(new TypeError('Failed to fetch'))
    await expect(uploadPhoto(5, file)).rejects.toBeInstanceOf(BackendUnavailableError)

    stubFetch({ ok: false, status: 500 })
    await expect(uploadPhoto(5, file)).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})

describe('removePhoto', () => {
  it('sends DELETE to the photo URL and resolves on 204', async () => {
    const fetchMock = stubFetch({ ok: true, status: 204 })

    await expect(removePhoto(5)).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes/5/photo', { method: 'DELETE' })
  })

  it('throws NotFoundError on 404 and UnauthenticatedError on 401', async () => {
    stubFetch({ ok: false, status: 404 })
    await expect(removePhoto(999)).rejects.toBeInstanceOf(NotFoundError)

    stubFetch({ ok: false, status: 401 })
    await expect(removePhoto(5)).rejects.toBeInstanceOf(UnauthenticatedError)
  })

  it('throws BackendUnavailableError on a network error', async () => {
    stubFetch(new TypeError('Failed to fetch'))
    await expect(removePhoto(5)).rejects.toBeInstanceOf(BackendUnavailableError)
  })
})
