import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { RouterView, createMemoryHistory, createRouter } from 'vue-router'
import ConfirmationEventBus from 'primevue/confirmationeventbus'
import ToastEventBus from 'primevue/toasteventbus'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import { routes } from '../router'

function response(status: number, body?: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

type Handler =
  | { ok: boolean; status: number; json: () => Promise<unknown> }
  | Error
  | (() => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> } | Error>)

/** Stubs fetch with handlers keyed by "METHOD url"; unknown keys answer 404. */
function stubApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn((url: string, init?: { method?: string }) => {
    const handler = handlers[`${init?.method ?? 'GET'} ${url}`]
    if (handler === undefined) return Promise.resolve(response(404))
    if (typeof handler === 'function') return handler()
    if (handler instanceof Error) return Promise.reject(handler)
    return Promise.resolve(handler as Response)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function postsTo(fetchMock: Mock): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as { method?: string } | undefined)?.method === 'POST')
    .map(([, init]) => JSON.parse((init as { body: string }).body))
}

function putsTo(fetchMock: Mock): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as { method?: string } | undefined)?.method === 'PUT')
    .map(([, init]) => JSON.parse((init as { body: string }).body))
}

const listItem = (nr: number, over: object = {}) => ({
  id: nr,
  nr,
  name: `Recipe ${nr}`,
  effort: null,
  time_minutes: null,
  kids_favorite: null,
  tags: [],
  ...over,
})

const detailRecipe = (over: object = {}) => ({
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
  created_at: '2026-10-01T10:00:00',
  updated_at: '2026-10-01T10:00:00',
  ...over,
})

/**
 * Mounts the view through a RouterView: onBeforeRouteLeave only registers its
 * guard inside a rendered route component (vue-router warns VUE_ROUTER_R0020).
 * The mount is attached to the document so focus and portals behave as in the app.
 */
async function mountForm(path: string) {
  // jsdom has no matchMedia; the detail view reached after a save uses it.
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      media: '',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  )
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const host = document.createElement('div')
  document.body.appendChild(host)
  const wrapper = mountWithPrimeVue(RouterView, {
    global: { plugins: [router] },
    attachTo: host,
  })
  await flushPromises()
  currentWrapper = wrapper
  return { wrapper, router }
}

let currentWrapper: { unmount: () => void } | null = null

/** The confirm options the last confirmation asked for, or null when none was asked. */
function lastConfirm(confirmSpy: Mock) {
  const calls = confirmSpy.mock.calls.filter((call) => call[0] === 'confirm')
  return calls.length === 0 ? null : (calls[calls.length - 1]![1] as Record<string, unknown>)
}

afterEach(() => {
  currentWrapper?.unmount()
  currentWrapper = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('RecipeFormView, create mode', () => {
  it('sends nr 8 and empty optional fields for a recipe with only a name, then opens the detail view and toasts', async () => {
    const created = detailRecipe({ id: 9, nr: 8, name: 'Lentil soup' })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1), listItem(2), listItem(7)], total: 3 }),
      'POST /api/recipes': response(201, created),
    })
    const toastSpy = vi.spyOn(ToastEventBus, 'emit')

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toEqual([
      {
        nr: 8,
        name: 'Lentil soup',
        effort: null,
        time_minutes: null,
        servings: null,
        kids_favorite: null,
        ingredients: null,
        steps: null,
        tags: [],
      },
    ])
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
    expect(toastSpy).toHaveBeenCalledWith(
      'add',
      expect.objectContaining({ summary: 'Recipe saved.' }),
    )
  })

  it('shows "Saving …" and a disabled submit button while the request is open, and sends one request on a double tap', async () => {
    let releasePost: (value: { ok: boolean; status: number; json: () => Promise<unknown> }) => void =
      () => undefined
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1), listItem(2), listItem(7)], total: 3 }),
      'POST /api/recipes': () =>
        new Promise((resolve) => {
          releasePost = resolve
        }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')

    // jsdom does not submit a form on a button click, so the two presses are
    // sent as two submit events; in the app the disabled button blocks the second.
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const submit = wrapper.find('.action-bar button[type="submit"]')
    expect(submit.attributes('disabled')).toBeDefined()
    expect(submit.text()).toContain('Saving …')

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(postsTo(fetchMock)).toHaveLength(1)

    releasePost(response(201, detailRecipe({ id: 9, nr: 8, name: 'Lentil soup' })))
    await flushPromises()
    expect(postsTo(fetchMock)).toHaveLength(1)
  })

  it('rejects a name of only spaces before sending, shows the message under the field and links to it from the summary', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('   ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toHaveLength(0)
    expect(wrapper.find('#name-error').text()).toContain('Enter a name')
    const summaryLink = wrapper.find('.alert a[href="#name"]')
    expect(summaryLink.exists()).toBe(true)
    expect(summaryLink.text()).toBe('Name')
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('   ')
  })

  it('shows a 422 message under the field it names and in the summary, and keeps the input', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
      'POST /api/recipes': response(422, {
        detail: [{ loc: ['body', 'time_minutes'], msg: 'Time must be 0 or more.' }],
      }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')
    await wrapper.find('#time').setValue('-5')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toHaveLength(1)
    expect(wrapper.find('#time-error').text()).toContain('Time must be 0 or more.')
    expect(wrapper.find('.alert a[href="#time"]').text()).toBe('Time')
    expect((wrapper.find('#time').element as HTMLInputElement).value).toBe('-5')
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Lentil soup')
  })

  it('shows "Could not save the recipe" when the server does not answer, and keeps the input', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
      'POST /api/recipes': new TypeError('Failed to fetch'),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.alert').text()).toContain('Could not save the recipe')
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Lentil soup')
  })

  it('focuses the error summary after a failed submit', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const alert = wrapper.find('.alert')
    expect(alert.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(alert.element)
  })
})

describe('RecipeFormView, API field errors', () => {
  it('shows a 422 message under servings, marks the field and keeps the input', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
      'POST /api/recipes': response(422, {
        detail: [{ loc: ['body', 'servings'], msg: 'Servings must be 0 or more.' }],
      }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')
    await wrapper.find('#servings').setValue('-1')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('#servings-error').text()).toContain('Servings must be 0 or more.')
    expect(wrapper.find('#servings').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('#servings').element.closest('.field')!.className).toContain('has-error')
    expect(wrapper.find('.alert a[href="#servings"]').text()).toBe('Serves')
    expect((wrapper.find('#servings').element as HTMLInputElement).value).toBe('-1')
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Lentil soup')
  })

  it('shows 422 messages under kids, effort and tags, each with aria-invalid', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
      'POST /api/recipes': response(422, {
        detail: [
          { loc: ['body', 'kids_favorite'], msg: "Kids' favorite must be 0 or more." },
          { loc: ['body', 'effort'], msg: 'Effort must be 1 or more.' },
          { loc: ['body', 'tags'], msg: 'Tags must be a list of strings.' },
        ],
      }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('#kids-error').text()).toContain("Kids' favorite must be 0 or more.")
    expect(wrapper.find('#kids').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('#effort-error').text()).toContain('Effort must be 1 or more.')
    expect(wrapper.find('.effort-select').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('#tags-error').text()).toContain('Tags must be a list of strings.')
    expect(wrapper.find('#tags').attributes('aria-invalid')).toBe('true')
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Lentil soup')
  })
})

describe('RecipeFormView, number conflict', () => {
  it('reloads the list and retries once on 409, then opens the detail view without an error', async () => {
    let listCall = 0
    let postCall = 0
    const fetchMock = stubApi({
      'GET /api/recipes': () => {
        listCall += 1
        // The parallel save landed nr 8 between the two list loads.
        return Promise.resolve(
          response(
            200,
            listCall === 1
            ? { items: [listItem(1), listItem(7)], total: 2 }
            : { items: [listItem(1), listItem(7), listItem(8)], total: 3 },
          ),
        )
      },
      'POST /api/recipes': () => {
        postCall += 1
        return Promise.resolve(
          postCall === 1
            ? response(409, { detail: { message: 'Number 8 is already used.' } })
            : response(201, detailRecipe({ id: 9, nr: 9, name: 'Lentil soup' })),
        )
      },
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // The first 409 reloads the list (now with nr 8) and retries with nr 9.
    const listCalls = fetchMock.mock.calls.filter(
      ([url, init]) => url === '/api/recipes' && (init as { method?: string } | undefined)?.method === undefined,
    ).length
    expect(listCalls).toBe(2)
    expect(postsTo(fetchMock)).toHaveLength(2)
    expect(postsTo(fetchMock)[1]).toEqual(expect.objectContaining({ nr: 9 }))
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
    expect(wrapper.find('.alert').exists()).toBe(false)
  })

  it('shows the save-failed message when the retry conflicts again', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1), listItem(7)], total: 2 }),
      'POST /api/recipes': response(409, { detail: { message: 'Number 8 is already used.' } }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lentil soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toHaveLength(2)
    expect(wrapper.find('.alert').text()).toContain('Could not save the recipe')
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Lentil soup')
  })
})

describe('RecipeFormView, edit mode', () => {
  it('loads recipe 4, sends a full replace with nr 12 and opens the detail view', async () => {
    const stored = detailRecipe({
      name: 'Pasta',
      effort: 2,
      time_minutes: 45,
      servings: 4,
      kids_favorite: 9,
      ingredients: '500 g spaghetti',
      steps: 'Boil water',
      tags: ['main', 'pasta'],
    })
    const replaced = { ...stored, name: 'Spaghetti', tags: ['main'] }
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1), listItem(12, { tags: ['main'] })], total: 2 }),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, replaced),
    })
    const toastSpy = vi.spyOn(ToastEventBus, 'emit')

    const { wrapper, router } = await mountForm('/recipes/4/edit')

    // The form shows all stored values.
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Pasta')
    expect((wrapper.find('#time').element as HTMLInputElement).value).toBe('45')
    const effortButtons = wrapper.findAll('.effort-select button')
    expect(effortButtons.map((button) => button.text())).toEqual([
      'Not set',
      'Easy',
      'Medium',
      'Elaborate',
    ])
    expect(effortButtons[2]!.attributes('aria-pressed')).toBe('true')
    expect((wrapper.find('#kids').element as HTMLInputElement).value).toBe('9')
    expect((wrapper.find('#ingredients').element as HTMLTextAreaElement).value).toBe(
      '500 g spaghetti',
    )
    expect(wrapper.find('.chip').text()).toContain('main')

    await wrapper.find('#name').setValue('Spaghetti')
    const removePasta = wrapper.findAll('[aria-label^="Remove tag"]').find((button) =>
      (button.attributes('aria-label') ?? '').includes('pasta'),
    )
    await removePasta!.trigger('click')
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(putsTo(fetchMock)).toEqual([
      {
        nr: 12,
        name: 'Spaghetti',
        effort: 2,
        time_minutes: 45,
        servings: 4,
        kids_favorite: 9,
        ingredients: '500 g spaghetti',
        steps: 'Boil water',
        tags: ['main'],
      },
    ])
    expect(router.currentRoute.value.fullPath).toBe('/recipes/4')
    expect(toastSpy).toHaveBeenCalledWith(
      'add',
      expect.objectContaining({ summary: 'Recipe saved.' }),
    )
  })

  it('shows the not-found hint of the detail view for an unknown id', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'GET /api/recipes/999': response(404),
    })

    const { wrapper } = await mountForm('/recipes/999/edit')

    expect(wrapper.text()).toContain('Recipe not found')
    expect(wrapper.find('a').attributes('href')).toBe('/')
  })
})

describe('RecipeFormView, field help', () => {
  it('shows "Not set" selected on a new form and still sends a null effort', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1 })),
    })

    const { wrapper } = await mountForm('/recipes/new')
    const notSet = wrapper.findAll('.effort-select button')[0]!
    expect(notSet.text()).toBe('Not set')
    expect(notSet.attributes('aria-pressed')).toBe('true')

    await wrapper.find('#name').setValue('Soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)[0]).toEqual(expect.objectContaining({ effort: null }))
  })

  it('shows "Not set" selected when the stored effort is empty', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'GET /api/recipes/4': response(200, detailRecipe({ effort: null })),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')
    const notSet = wrapper.findAll('.effort-select button')[0]!
    expect(notSet.attributes('aria-pressed')).toBe('true')
  })

  it('sends the picked effort and "Not set" as an empty effort', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1 })),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    const medium = wrapper.findAll('.effort-select button')[2]!
    await medium.trigger('click')
    await flushPromises()
    expect(medium.attributes('aria-pressed')).toBe('true')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)[0]).toEqual(expect.objectContaining({ effort: 2 }))
  })

  it('gives 1 on "+" from an empty field and counts three presses as 3', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1 })),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    expect(wrapper.find('#kids').attributes('placeholder')).toBe('0–10')

    const more = wrapper.find('[aria-label="More"]')
    await more.trigger('click')
    await flushPromises()
    expect((wrapper.find('#kids').element as HTMLInputElement).value).toBe('1')
    await more.trigger('click')
    await more.trigger('click')
    await flushPromises()
    expect((wrapper.find('#kids').element as HTMLInputElement).value).toBe('3')

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(postsTo(fetchMock)[0]).toEqual(expect.objectContaining({ kids_favorite: 3 }))
  })

  it('disables "+" at 10 and "−" at 0', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [listItem(12)], total: 1 }),
      'GET /api/recipes/4': response(
        200,
        detailRecipe({ kids_favorite: 10, effort: null }),
      ),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')

    expect((wrapper.find('#kids').element as HTMLInputElement).value).toBe('10')
    expect(wrapper.find('[aria-label="More"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[aria-label="Less"]').attributes('disabled')).toBeUndefined()
  })

  it('disables "−" at 0', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [listItem(12)], total: 1 }),
      'GET /api/recipes/4': response(200, detailRecipe({ kids_favorite: 0 })),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')

    expect(wrapper.find('[aria-label="Less"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[aria-label="More"]').attributes('disabled')).toBeUndefined()
  })

  it('counts the non-empty lines of ingredients and steps live', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#ingredients').setValue('200 g Pasta\n\n1 Onion\n')
    await wrapper.find('#steps').setValue('Boil water\nCook pasta')
    await flushPromises()

    const counts = wrapper.findAll('.count-line')
    expect(counts[0]!.text()).toContain('2 ingredients')
    expect(counts[1]!.text()).toContain('2 steps')
  })
})

type mountWrapper = Awaited<ReturnType<typeof mountForm>>['wrapper']

/** The suggestion panel is teleported to the document body (Portal). */
function suggestionPanel(): Element | null {
  return document.querySelector('.p-autocomplete-overlay')
}

function suggestionOptions(): Element[] {
  return [...(suggestionPanel()?.querySelectorAll('[role="option"]') ?? [])]
}

describe('RecipeFormView, tags', () => {
  // The tag endpoint answers what the recipe list used to feed the suggestions with.
  const familyTags = response(200, [{ name: 'family', recipes: 4 }])

  /**
   * Types into the tag input and waits for the suggestion search. The search
   * runs in a setTimeout inside PrimeVue; fake timers make the wait
   * deterministic instead of racing the machine.
   */
  async function typeInTags(wrapper: mountWrapper, text: string) {
    vi.useFakeTimers()
    await wrapper.find('#tags').setValue(text)
    await vi.advanceTimersByTimeAsync(0)
  }

  it('suggests an existing tag with its use count and offers to add the typed text', async () => {
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }), 'GET /api/tags': familyTags })

    const { wrapper } = await mountForm('/recipes/new')
    await typeInTags(wrapper, 'FA')

    const panel = suggestionPanel()
    expect(panel).not.toBeNull()
    expect(panel!.textContent).toContain('family')
    expect(panel!.textContent).toContain('4 recipes')
    expect(panel!.textContent).toContain('Add new tag “FA”')
    vi.useRealTimers()
  })

  it('sends only the remaining tag after a chip is removed', async () => {
    const stored = detailRecipe({ tags: ['main', 'pasta'] })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(12)], total: 1 }),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, stored),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')
    expect(wrapper.findAll('.chip').map((chip) => chip.text())).toEqual(['main', 'pasta'])

    const removePasta = wrapper.find('[aria-label="Remove tag pasta"]')
    await removePasta.trigger('click')
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(putsTo(fetchMock)[0]).toEqual(expect.objectContaining({ tags: ['main'] }))
  })

  it('does not add a tag that differs from a chosen one only in case', async () => {
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }), 'GET /api/tags': familyTags })

    const { wrapper } = await mountForm('/recipes/new')
    const input = wrapper.find('#tags')
    await typeInTags(wrapper, 'fa')
    const createRow = suggestionOptions().find((option) =>
      option.textContent?.includes('Add new tag'),
    )
    expect(createRow).toBeDefined()
    createRow!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)

    expect(wrapper.findAll('.chip').map((chip) => chip.text())).toContain('fa')

    await input.setValue('FA')
    await vi.advanceTimersByTimeAsync(0)
    const panel = suggestionPanel()
    expect(panel).not.toBeNull()
    expect(panel!.textContent).not.toContain('Add new tag')
    vi.useRealTimers()
  })
})

describe('RecipeFormView, unsaved changes', () => {
  it('leaves an unchanged form without asking', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }) })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('.action-bar .btn-text').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(confirmSpy).not.toHaveBeenCalledWith(
      'confirm',
      expect.objectContaining({ header: 'Discard your changes?' }),
    )
  })

  it('asks before leaving a changed form and keeps it on "Keep editing"', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }) })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Changed')
    await wrapper.find('.action-bar .btn-text').trigger('click')
    await flushPromises()

    const options = lastConfirm(confirmSpy)
    expect(options).not.toBeNull()
    expect(options!['header']).toBe('Discard your changes?')
    expect(options!['rejectLabel']).toBe('Keep editing')
    expect(options!['acceptLabel']).toBe('Discard changes')
    expect(options!['acceptClass']).toBe('confirm-danger')
    expect(options!['defaultFocus']).toBe('reject')
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')

    ;(options!['reject'] as () => void)()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
  })

  it('leaves to the detail view on "Discard changes" in the edit form', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'GET /api/recipes/4': response(200, detailRecipe()),
    })

    const { wrapper, router } = await mountForm('/recipes/4/edit')
    await wrapper.find('#name').setValue('Changed')
    await wrapper.find('.action-bar .btn-text').trigger('click')
    await flushPromises()

    const options = lastConfirm(confirmSpy)
    ;(options!['accept'] as () => void)()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/recipes/4')
  })

  it('asks before the back link leads away from a changed form', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }) })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Changed')
    await wrapper.find('.form-head a').trigger('click')
    await flushPromises()

    expect(lastConfirm(confirmSpy)).not.toBeNull()
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
  })

  it('asks the browser before reload or closing while the form is dirty, and not while it is clean', async () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }) })

    const { wrapper } = await mountForm('/recipes/new')
    const handler = addSpy.mock.calls
      .find(([type]) => type === 'beforeunload')![1] as (event: BeforeUnloadEvent) => void

    const cleanEvent = { preventDefault: vi.fn() }
    handler(cleanEvent as unknown as BeforeUnloadEvent)
    expect(cleanEvent.preventDefault).not.toHaveBeenCalled()

    await wrapper.find('#name').setValue('Changed')
    const dirtyEvent = { preventDefault: vi.fn() }
    handler(dirtyEvent as unknown as BeforeUnloadEvent)
    expect(dirtyEvent.preventDefault).toHaveBeenCalled()
  })

  it('does not ask after a successful save', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1 })),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
    expect(lastConfirm(confirmSpy)).toBeNull()
  })
})