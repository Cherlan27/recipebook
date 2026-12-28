import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { RouterView, createMemoryHistory, createRouter } from 'vue-router'
import ConfirmationEventBus from 'primevue/confirmationeventbus'
import ToastEventBus from 'primevue/toasteventbus'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import { routes } from '../router'
import RecipePhotoField from '../components/RecipePhotoField.vue'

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
  source_url: null,
  meal_prep: false,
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
        source_url: null,
        meal_prep: false,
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
        source_url: null,
        meal_prep: false,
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

describe('RecipeFormView, photo', () => {
  const jpg = (size = 1024): File =>
    new File([new Uint8Array(size)], 'photo.jpg', { type: 'image/jpeg' })

  function choosePhoto(
    wrapper: { find: (selector: string) => { element: HTMLInputElement; trigger: (event: string) => Promise<void> } },
    file: File,
  ) {
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    input.trigger('change')
  }

  function photoPuts(fetchMock: Mock): { method: string; body: unknown }[] {
    return fetchMock.mock.calls
      .filter(([url]) => (url as string).endsWith('/photo'))
      .map(([, init]) => ({
        method: (init as { method?: string }).method ?? 'GET',
        body: (init as { body?: unknown }).body,
      }))
  }

  function recipeJsonPuts(fetchMock: Mock): unknown[] {
    return fetchMock.mock.calls
      .filter(
        ([url, init]) =>
          (init as { method?: string } | undefined)?.method === 'PUT' &&
          !(url as string).endsWith('/photo'),
      )
      .map(([, init]) => JSON.parse((init as { body: string }).body))
  }

  /** The stubs the detail view needs after a save navigates to it. */
  const detailStubs = (id: number, over: object = {}) => ({
    [`GET /api/recipes/${id}`]: response(200, detailRecipe({ id, ...over })),
    [`GET /api/recipes/${id}/planned-dates`]: response(200, []),
  })

  it('creates the recipe, then uploads the photo, and opens the detail view', async () => {
    const created = detailRecipe({ id: 9, nr: 1, photo: null })
    const uploaded = detailRecipe({ id: 9, nr: 1, photo: 'tok9' })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, created),
      'PUT /api/recipes/9/photo': response(200, uploaded),
      ...detailStubs(9, { photo: 'tok9' }),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toHaveLength(1)
    const photoCalls = photoPuts(fetchMock)
    expect(photoCalls).toHaveLength(1)
    expect(photoCalls[0]!.method).toBe('PUT')
    expect(photoCalls[0]!.body).toBeInstanceOf(File)
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
  })

  it('removes the photo on save and keeps the recipe unchanged', async () => {
    const stored = detailRecipe({ id: 4, photo: 'tok4' })
    const fetchMock = stubApi({
      ...detailStubs(4, { photo: null }),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, stored),
      'DELETE /api/recipes/4/photo': response(204),
    })

    const { wrapper, router } = await mountForm('/recipes/4/edit')
    const remove = wrapper
      .findAll('.photo-buttons button')
      .find((button) => button.text() === 'Remove photo')!
    await remove.trigger('click')
    await flushPromises()
    expect(wrapper.find('.photo-status').text()).toBe('The photo will be removed when you save')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const deletes = fetchMock.mock.calls.filter(
      ([url, init]) =>
        (url as string) === '/api/recipes/4/photo' &&
        (init as { method?: string }).method === 'DELETE',
    )
    expect(deletes).toHaveLength(1)
    expect(router.currentRoute.value.fullPath).toBe('/recipes/4')
  })

  it('asks "Discard your changes?" when leaving with a chosen photo and sends nothing', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('.action-bar .btn-text').trigger('click')
    await flushPromises()

    const options = lastConfirm(confirmSpy)
    expect(options!['header']).toBe('Discard your changes?')
    ;(options!['accept'] as () => void)()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(postsTo(fetchMock)).toEqual([])
    expect(photoPuts(fetchMock)).toEqual([])
  })

  it('keeps the form, shows the failed-upload alert and repeats only the upload on "Try again"', async () => {
    let uploadCount = 0
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1, photo: null })),
      'PUT /api/recipes/9/photo': () => {
        uploadCount += 1
        return uploadCount === 1
          ? Promise.reject(new TypeError('Failed to fetch'))
          : Promise.resolve(response(200, detailRecipe({ id: 9, nr: 1, photo: 'tok9' })))
      },
      ...detailStubs(9, { photo: 'tok9' }),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // The recipe is saved, the form stays open and says so.
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
    const alert = wrapper.find('.alert[role="alert"]')
    expect(alert.text()).toContain('The recipe is saved, but the photo is not')
    expect(wrapper.find('h1').text()).toBe('Edit recipe')

    const tryAgain = wrapper
      .findAll('.action-bar button')
      .find((button) => button.text() === 'Try again')!
    await tryAgain.trigger('click')
    await flushPromises()

    expect(postsTo(fetchMock)).toHaveLength(1)
    expect(recipeJsonPuts(fetchMock)).toEqual([])
    expect(photoPuts(fetchMock)).toHaveLength(2)
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
  })

  it('sends changed fields before the repeated upload', async () => {
    const stored = detailRecipe({ id: 4, photo: null })
    let uploadCount = 0
    const fetchMock = stubApi({
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, { ...stored, ingredients: 'new' }),
      'PUT /api/recipes/4/photo': () => {
        uploadCount += 1
        return uploadCount === 1
          ? Promise.reject(new TypeError('Failed to fetch'))
          : Promise.resolve(response(200, { ...stored, photo: 'tok4' }))
      },
      ...detailStubs(4, { photo: 'tok4' }),
    })

    const { wrapper, router } = await mountForm('/recipes/4/edit')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.alert[role="alert"]').exists()).toBe(true)

    await wrapper.find('#ingredients').setValue('new')
    const tryAgain = wrapper
      .findAll('.action-bar button')
      .find((button) => button.text() === 'Try again')!
    await tryAgain.trigger('click')
    await flushPromises()

    // The first save sent the recipe once; the repeated save sends it again
    // with the changed ingredients, then uploads the photo.
    const recipePuts = recipeJsonPuts(fetchMock)
    expect(recipePuts).toHaveLength(2)
    expect(recipePuts[1]).toEqual(expect.objectContaining({ ingredients: 'new' }))
    expect(photoPuts(fetchMock)).toHaveLength(2)
    expect(router.currentRoute.value.fullPath).toBe('/recipes/4')
  })

  it('drops the file, shows the refusal and offers "Save changes" without "Try again"', async () => {
    const stored = detailRecipe({ id: 4, photo: 'tok4' })
    stubApi({
      ...detailStubs(4),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4/photo': response(422, {
        detail: { message: 'This photo could not be read. Choose another one.' },
      }),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const alert = wrapper.find('.alert[role="alert"]')
    expect(alert.text()).toContain('The recipe is saved, but the photo is not')
    expect(alert.text()).toContain('This photo could not be read. Choose another one.')
    const actionButtons = wrapper.findAll('.action-bar button').map((button) => button.text())
    expect(actionButtons).not.toContain('Try again')
    expect(actionButtons).toContain('Save changes')
    // The preview is back to the stored photo.
    expect(wrapper.find('.photo-preview img.photo').attributes('src')).toBe(
      '/api/recipes/4/photo?size=small&v=tok4',
    )
  })

  it('ends in the alert on a 413 of the proxy without a JSON body', async () => {
    const stored = detailRecipe({ id: 4, photo: null })
    stubApi({
      ...detailStubs(4),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, stored),
      // Caddy answers a body above its limit with 413 and no JSON body.
      'PUT /api/recipes/4/photo': {
        ok: false,
        status: 413,
        json: () => Promise.reject(new SyntaxError('Unexpected token < in JSON at position 0')),
      },
    })

    const { wrapper } = await mountForm('/recipes/4/edit')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const alert = wrapper.find('.alert[role="alert"]')
    expect(alert.text()).toContain('The recipe is saved, but the photo is not')
    expect(alert.text()).toContain('This photo could not be accepted. Choose another one.')
    const actionButtons = wrapper.findAll('.action-bar button').map((button) => button.text())
    expect(actionButtons).not.toContain('Try again')
    expect(actionButtons).toContain('Save changes')
  })

  it('ends in the alert on an unexpected status of the upload, with "Try again"', async () => {
    const stored = detailRecipe({ id: 4, photo: null })
    stubApi({
      ...detailStubs(4),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, stored),
      // Another status than the known ones: the file stays, "Try again" can
      // repeat the upload.
      'PUT /api/recipes/4/photo': response(400, { detail: 'Bad request' }),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const alert = wrapper.find('.alert[role="alert"]')
    expect(alert.text()).toContain('The recipe is saved, but the photo is not')
    expect(alert.text()).toContain('The upload did not work. Try again, or leave without the photo.')
    const actionButtons = wrapper.findAll('.action-bar button').map((button) => button.text())
    expect(actionButtons).toContain('Try again')
    // The chosen file stays for the repeated upload.
    expect(wrapper.find('.photo-preview img.photo').exists()).toBe(true)
  })

  it('leaves to the detail view without a question on "Leave without photo"', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    const stored = detailRecipe({ id: 4, photo: null })
    stubApi({
      ...detailStubs(4),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4/photo': () => Promise.reject(new TypeError('Failed to fetch')),
    })

    const { wrapper, router } = await mountForm('/recipes/4/edit')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const leave = wrapper
      .findAll('.action-bar button')
      .find((button) => button.text() === 'Leave without photo')!
    await leave.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/recipes/4')
    expect(lastConfirm(confirmSpy)).toBeNull()
  })

  it('asks the discard question on "Leave without photo" when a field changed after the failure', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    const stored = detailRecipe({ id: 4, photo: null })
    stubApi({
      ...detailStubs(4),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4/photo': () => Promise.reject(new TypeError('Failed to fetch')),
    })

    const { wrapper, router } = await mountForm('/recipes/4/edit')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    await wrapper.find('#ingredients').setValue('changed')

    const leave = wrapper
      .findAll('.action-bar button')
      .find((button) => button.text() === 'Leave without photo')!
    await leave.trigger('click')
    await flushPromises()

    expect(lastConfirm(confirmSpy)).not.toBeNull()
    expect(router.currentRoute.value.fullPath).toBe('/recipes/4/edit')
  })

  it('stays on the form when a field changed during the upload, and keeps the input', async () => {
    // Review R3: input typed while the photo is sent must not be lost.
    let releaseUpload: () => void
    const uploadGate = new Promise<void>((resolve) => {
      releaseUpload = resolve
    })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1, photo: null })),
      'PUT /api/recipes/9/photo': async () => {
        await uploadGate
        return response(200, detailRecipe({ id: 9, nr: 1, photo: 'tok9' }))
      },
      'PUT /api/recipes/9': response(200, detailRecipe({ id: 9, nr: 1, photo: 'tok9' })),
      ...detailStubs(9, { photo: 'tok9' }),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // The user types into "Steps" while the photo is still being sent.
    await wrapper.find('#steps').setValue('Chop the onion.')
    releaseUpload!()
    await flushPromises()

    // The form stays open and the typed text is still there (review R3).
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
    expect((wrapper.find('#steps').element as HTMLTextAreaElement).value).toBe('Chop the onion.')
    expect(postsTo(fetchMock)).toHaveLength(1)

    // The next save sends the changed recipe and then opens the detail view.
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(postsTo(fetchMock)).toHaveLength(1)
    const replaces = recipeJsonPuts(fetchMock)
    expect(replaces).toHaveLength(1)
    expect((replaces[0] as { steps: string }).steps).toBe('Chop the onion.')
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
  })

  it('shows the stored photo of the upload answer while the form stays for a changed field', async () => {
    // Review R3 correction: the open form takes the photo token of the upload
    // answer, so it shows the stored photo and not "No photo yet".
    let releaseUpload: () => void
    const uploadGate = new Promise<void>((resolve) => {
      releaseUpload = resolve
    })
    stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1, photo: null })),
      'PUT /api/recipes/9/photo': async () => {
        await uploadGate
        return response(200, detailRecipe({ id: 9, nr: 1, photo: 'tok9' }))
      },
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // A field changes during the upload, so the form stays open (review R3).
    await wrapper.find('#steps').setValue('Chop the onion.')
    releaseUpload!()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
    expect(wrapper.find('.photo-status').text()).toBe('Current photo')
    expect(wrapper.find('.photo-preview img.photo').attributes('src')).toBe(
      '/api/recipes/9/photo?size=small&v=tok9',
    )
  })

  it('keeps a photo choice made during the upload, stays in the form and sends it on the next save', async () => {
    // Review R3 correction: a choice the user makes during the upload is not
    // the one that was sent; it stays and the next save sends it.
    let releaseUpload: () => void
    const uploadGate = new Promise<void>((resolve) => {
      releaseUpload = resolve
    })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1, photo: null })),
      'PUT /api/recipes/9/photo': async () => {
        await uploadGate
        return response(200, detailRecipe({ id: 9, nr: 1, photo: 'tok9' }))
      },
      'DELETE /api/recipes/9/photo': response(204),
      ...detailStubs(9, { photo: 'tok9' }),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // While the photo is sent, the choice changes to "remove".
    wrapper.findComponent(RecipePhotoField).vm.$emit('update:modelValue', { kind: 'remove' })
    await flushPromises()
    releaseUpload!()
    await flushPromises()

    // The form stays and the open choice is not lost.
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
    expect(wrapper.find('.photo-status').text()).toBe('The photo will be removed when you save')

    // The next save sends the open choice.
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    const deletes = fetchMock.mock.calls.filter(
      ([url, init]) =>
        url === '/api/recipes/9/photo' &&
        (init as { method?: string } | undefined)?.method === 'DELETE',
    )
    expect(deletes).toHaveLength(1)
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
  })

  it('disables the submit button and shows "Uploading photo …" while the photo is sent', async () => {
    stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1, photo: null })),
      'PUT /api/recipes/9/photo': () => new Promise(() => undefined) as Promise<Response>,
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const submit = wrapper.find('button[type="submit"]')
    expect(submit.attributes('disabled')).toBeDefined()
    expect(submit.text()).toContain('Uploading photo …')
  })

  it('uploads the photo after logging in again and creates no second recipe', async () => {
    const { currentUser, markLoggedOut } = await import('../auth')
    currentUser.value = 'Anna'
    let uploadCount = 0
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, detailRecipe({ id: 9, nr: 1, photo: null })),
      'PUT /api/recipes/9/photo': () => {
        uploadCount += 1
        return uploadCount === 1
          ? Promise.resolve(response(401))
          : Promise.resolve(response(200, detailRecipe({ id: 9, nr: 1, photo: 'tok9' })))
      },
      'POST /api/auth/login': response(200, { username: 'Anna' }),
      ...detailStubs(9, { photo: 'tok9' }),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Soup')
    choosePhoto(wrapper, jpg())
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const dialog = document.querySelector('.p-dialog')
    expect(dialog).not.toBeNull()
    const password = document.querySelector<HTMLInputElement>('#dialog-login-password')!
    password.value = 'new-test-password'
    password.dispatchEvent(new Event('input'))
    await flushPromises()
    const loginButton = [...(dialog?.querySelectorAll('button') ?? [])].find((button) =>
      button.textContent?.includes('Log in and save'),
    )!
    ;(loginButton as HTMLButtonElement).click()
    await flushPromises()

    // Exactly one create request (the login POST does not count), two uploads.
    const creates = fetchMock.mock.calls.filter(
      ([url, init]) =>
        url === '/api/recipes' && (init as { method?: string } | undefined)?.method === 'POST',
    )
    expect(creates).toHaveLength(1)
    expect(photoPuts(fetchMock)).toHaveLength(2)
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
    markLoggedOut()
  })
})
describe('RecipeFormView, source', () => {
  const SOURCE_ERROR =
    'This is not a web address. Enter only the address, for example www.example.com/soup.'

  it('sends the source text as typed and creates the recipe (scenario "Recipe with a source is created")', async () => {
    const created = detailRecipe({
      id: 9,
      nr: 1,
      name: 'Pasta',
      source_url: 'https://www.example.com/soup',
    })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'POST /api/recipes': response(201, created),
    })

    const { wrapper, router } = await mountForm('/recipes/new')
    expect((wrapper.find('#source').element as HTMLInputElement).value).toBe('')
    await wrapper.find('#name').setValue('Pasta')
    await wrapper.find('#source').setValue('www.example.com/soup')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toEqual([
      expect.objectContaining({ name: 'Pasta', source_url: 'www.example.com/soup' }),
    ])
    expect(router.currentRoute.value.fullPath).toBe('/recipes/9')
  })

  it('shows the full address, and sends an empty source after the field was cleared (scenario "Source is changed and removed")', async () => {
    const stored = detailRecipe({ source_url: 'https://www.example.com/soup' })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, { ...stored, source_url: null }),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')
    expect((wrapper.find('#source').element as HTMLInputElement).value).toBe(
      'https://www.example.com/soup',
    )

    await wrapper.find('#source').setValue('')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(putsTo(fetchMock)).toEqual([expect.objectContaining({ source_url: null })])
  })

  it('shows a refused source under "Source" and in the summary, and keeps all values (scenario "Source is refused")', async () => {
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1)], total: 1 }),
      'POST /api/recipes': response(422, {
        detail: [{ loc: ['body', 'source_url'], msg: SOURCE_ERROR }],
      }),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Pasta')
    await wrapper.find('#source').setValue('Omas Kochbuch, Seite 12')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toHaveLength(1)
    expect(wrapper.find('#source-error').text()).toContain(SOURCE_ERROR)
    expect(wrapper.find('.alert a[href="#source"]').text()).toBe('Source')
    expect(wrapper.find('#source').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('#source').attributes('aria-describedby')).toContain('source-hint')
    expect(wrapper.find('#source').attributes('aria-describedby')).toContain('source-error')
    expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('Pasta')
    expect((wrapper.find('#source').element as HTMLInputElement).value).toBe(
      'Omas Kochbuch, Seite 12',
    )
  })

  it('asks "Discard your changes?" when only the source changed (scenario "Leaving with a changed source")', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }) })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#source').setValue('www.example.com/soup')
    await wrapper.find('.action-bar .btn-text').trigger('click')
    await flushPromises()

    const options = lastConfirm(confirmSpy)
    expect(options).not.toBeNull()
    expect(options!['header']).toBe('Discard your changes?')
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
  })
})

describe('RecipeFormView, meal prep', () => {
  it('creates a recipe for meal prep with the switch on (scenario "Recipe for meal prep is created")', async () => {
    const created = detailRecipe({ id: 9, nr: 8, name: 'Lasagne', meal_prep: true })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1), listItem(7)], total: 2 }),
      'POST /api/recipes': response(201, created),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lasagne')
    await wrapper.find('#meal-prep').setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toEqual([
      expect.objectContaining({ name: 'Lasagne', meal_prep: true }),
    ])
  })

  it('sends meal_prep false without touching the switch (scenario "Recipe for meal prep is created")', async () => {
    const created = detailRecipe({ id: 9, nr: 8, name: 'Lasagne' })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [listItem(1), listItem(7)], total: 2 }),
      'POST /api/recipes': response(201, created),
    })

    const { wrapper } = await mountForm('/recipes/new')
    await wrapper.find('#name').setValue('Lasagne')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postsTo(fetchMock)).toEqual([
      expect.objectContaining({ name: 'Lasagne', meal_prep: false }),
    ])
  })

  it('sends meal_prep false after the switch was turned off (scenario "Meal prep is switched off")', async () => {
    const stored = detailRecipe({ name: 'Lasagne', meal_prep: true })
    const fetchMock = stubApi({
      'GET /api/recipes': response(200, { items: [], total: 0 }),
      'GET /api/recipes/4': response(200, stored),
      'PUT /api/recipes/4': response(200, { ...stored, meal_prep: false }),
    })

    const { wrapper } = await mountForm('/recipes/4/edit')
    expect((wrapper.find('#meal-prep').element as HTMLInputElement).checked).toBe(true)

    await wrapper.find('#meal-prep').setValue(false)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(putsTo(fetchMock)).toEqual([
      expect.objectContaining({ name: 'Lasagne', meal_prep: false }),
    ])
  })

  it('asks "Discard your changes?" when only the switch changed (scenario "Leaving with a changed switch")', async () => {
    const confirmSpy = vi.spyOn(ConfirmationEventBus, 'emit')
    stubApi({ 'GET /api/recipes': response(200, { items: [], total: 0 }) })

    const { wrapper, router } = await mountForm('/recipes/new')
    await wrapper.find('#meal-prep').setValue(true)
    await wrapper.find('.action-bar .btn-text').trigger('click')
    await flushPromises()

    const options = lastConfirm(confirmSpy)
    expect(options).not.toBeNull()
    expect(options!['header']).toBe('Discard your changes?')
    expect(router.currentRoute.value.fullPath).toBe('/recipes/new')
  })
})
