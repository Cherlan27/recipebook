import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import RecipePhotoField from './RecipePhotoField.vue'
import type { PhotoChoice } from './RecipePhotoField.vue'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

function chooseFile(wrapper: ReturnType<typeof mountField>, file: File) {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  input.trigger('change')
}

function jpg(name = 'photo.jpg', size = 1024): File {
  return new File([new Uint8Array(size)], name, { type: 'image/jpeg' })
}

function pdf(): File {
  return new File([new Uint8Array(1024)], 'plan.pdf', { type: 'application/pdf' })
}

function mountField(model: PhotoChoice = { kind: 'keep' }, storedPhoto: string | null = null) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const wrapper = mountWithPrimeVue(RecipePhotoField, {
    props: { modelValue: model, recipeId: 4, storedPhoto },
    attachTo: host,
  })
  return wrapper
}

/** The buttons of the photo field by their text. */
function buttons(wrapper: ReturnType<typeof mountField>) {
  return wrapper.findAll('.photo-buttons button')
}

function buttonTexts(wrapper: ReturnType<typeof mountField>): string[] {
  return buttons(wrapper).map((button) => button.text())
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('RecipePhotoField', () => {
  it('shows "No photo yet" and "Choose photo" without a stored photo', () => {
    const wrapper = mountField()

    expect(wrapper.find('.photo-status').text()).toBe('No photo yet')
    expect(buttonTexts(wrapper)).toEqual(['Choose photo'])
    expect(wrapper.find('.photo-preview.is-empty').exists()).toBe(true)
  })

  it('shows the stored photo with "Replace photo" and "Remove photo"', () => {
    const wrapper = mountField({ kind: 'keep' }, 'tok1')

    expect(wrapper.find('.photo-status').text()).toBe('Current photo')
    expect(buttonTexts(wrapper)).toEqual(['Replace photo', 'Remove photo'])
    const image = wrapper.find('.photo-preview img.photo')
    expect(image.attributes('src')).toBe('/api/recipes/4/photo?size=small&v=tok1')
    expect(image.attributes('alt')).toBe('Preview of the photo')
  })

  it('shows a chosen file as preview, updates the model and offers "Choose another" and "Undo"', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    const wrapper = mountField({ kind: 'keep' }, 'tok1')

    chooseFile(wrapper, jpg())
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ kind: 'new' })
    expect((wrapper.emitted('update:modelValue')?.at(-1)![0] as { file: File }).file.name).toBe(
      'photo.jpg',
    )
    expect(wrapper.find('.photo-status').text()).toBe('New photo, not saved yet')
    expect(buttonTexts(wrapper)).toEqual(['Choose another', 'Undo'])
    expect(wrapper.find('.photo-preview img.photo').attributes('src')).toBe('blob:preview')
  })

  it('returns to the stored photo on "Undo" and releases the object URL', async () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const wrapper = mountField({ kind: 'keep' }, 'tok1')

    chooseFile(wrapper, jpg())
    await flushPromises()
    await wrapper.findAll('.photo-buttons button').find((b) => b.text() === 'Undo')!.trigger('click')
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toEqual({ kind: 'keep' })
    expect(wrapper.find('.photo-status').text()).toBe('Current photo')
    expect(wrapper.find('.photo-preview img.photo').attributes('src')).toBe(
      '/api/recipes/4/photo?size=small&v=tok1',
    )
    expect(revokeSpy).toHaveBeenCalledWith('blob:preview')
    expect(createSpy).toHaveBeenCalledTimes(1)
  })

  it('returns to the empty preview on "Undo" without a stored photo', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const wrapper = mountField()

    chooseFile(wrapper, jpg())
    await flushPromises()
    await wrapper.findAll('.photo-buttons button').find((b) => b.text() === 'Undo')!.trigger('click')
    await flushPromises()

    expect(wrapper.find('.photo-status').text()).toBe('No photo yet')
    expect(wrapper.find('.photo-preview.is-empty').exists()).toBe(true)
  })

  it('says the photo will be removed and offers "Keep photo" and "Choose photo"', async () => {
    const wrapper = mountField({ kind: 'keep' }, 'tok1')

    await wrapper
      .findAll('.photo-buttons button')
      .find((b) => b.text() === 'Remove photo')!
      .trigger('click')
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toEqual({ kind: 'remove' })
    expect(wrapper.find('.photo-status').text()).toBe('The photo will be removed when you save')
    expect(buttonTexts(wrapper)).toEqual(['Keep photo', 'Choose photo'])
    expect(wrapper.find('.photo-preview.is-empty').exists()).toBe(true)

    await wrapper
      .findAll('.photo-buttons button')
      .find((b) => b.text() === 'Keep photo')!
      .trigger('click')
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toEqual({ kind: 'keep' })
    expect(wrapper.find('.photo-status').text()).toBe('Current photo')
  })

  it('refuses a file above 15 MB with an announced message and the focus on the button', async () => {
    const wrapper = mountField({ kind: 'keep' }, 'tok1')
    const choose = wrapper.findAll('.photo-buttons button')[0]!
    ;(choose.element as HTMLButtonElement).focus()

    chooseFile(wrapper, jpg('big.jpg', MAX_UPLOAD_BYTES + 1))
    await flushPromises()

    const error = wrapper.find('.field-error[role="alert"]')
    expect(error.text()).toContain('This photo is 16 MB. Choose one up to 15 MB.')
    // The message is connected to the choose button together with the hint (U6).
    const described = choose.attributes('aria-describedby')?.split(' ') ?? []
    expect(described).toContain(error.attributes('id'))
    expect(described.some((id) => wrapper.find(`#${id}`).exists())).toBe(true)
    // The current photo stays and the model is unchanged.
    expect(wrapper.find('.photo-preview img.photo').attributes('src')).toBe(
      '/api/recipes/4/photo?size=small&v=tok1',
    )
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(document.activeElement).toBe(choose.element)
  })

  it('refuses a file of the wrong type', async () => {
    const wrapper = mountField()

    chooseFile(wrapper, pdf())
    await flushPromises()

    expect(wrapper.find('.field-error[role="alert"]').text()).toContain(
      'This file type does not work. Choose a JPEG, PNG or WebP photo.',
    )
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('clears the error of a refused file on "Remove photo", "Keep photo" and "Undo"', async () => {
    // Review N2: the error of a refused file must not stay after the choice
    // buttons.
    const wrapper = mountField({ kind: 'keep' }, 'tok1')
    const click = async (text: string) => {
      await wrapper
        .findAll('.photo-buttons button')
        .find((button) => button.text() === text)!
        .trigger('click')
      await flushPromises()
    }

    chooseFile(wrapper, pdf())
    await flushPromises()
    expect(wrapper.find('.field-error[role="alert"]').exists()).toBe(true)
    await click('Remove photo')
    expect(wrapper.find('.field-error[role="alert"]').exists()).toBe(false)

    chooseFile(wrapper, pdf())
    await flushPromises()
    expect(wrapper.find('.field-error[role="alert"]').exists()).toBe(true)
    await click('Keep photo')
    expect(wrapper.find('.field-error[role="alert"]').exists()).toBe(false)

    chooseFile(wrapper, jpg())
    await flushPromises()
    chooseFile(wrapper, pdf())
    await flushPromises()
    expect(wrapper.find('.field-error[role="alert"]').exists()).toBe(true)
    await click('Undo')
    expect(wrapper.find('.field-error[role="alert"]').exists()).toBe(false)
  })

  it('clears the error and shows the preview for a suitable file after an error', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    const wrapper = mountField()

    chooseFile(wrapper, pdf())
    await flushPromises()
    expect(wrapper.find('.field-error[role="alert"]').exists()).toBe(true)

    chooseFile(wrapper, jpg())
    await flushPromises()

    expect(wrapper.find('.field-error').exists()).toBe(false)
    expect(wrapper.find('.photo-preview img.photo').attributes('src')).toBe('blob:preview')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ kind: 'new' })
  })

  it('releases the object URL when a new file replaces the chosen one', async () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const wrapper = mountField()

    chooseFile(wrapper, jpg('a.jpg'))
    await flushPromises()
    chooseFile(wrapper, jpg('b.jpg'))
    await flushPromises()

    expect(createSpy).toHaveBeenCalledTimes(2)
    expect(revokeSpy).toHaveBeenCalledTimes(1)
  })

  it('accepts the same file again after a refused one', async () => {
    const wrapper = mountField({ kind: 'keep' }, 'tok1')

    chooseFile(wrapper, pdf())
    await flushPromises()
    // The input is cleared after handling, so choosing the same file again works.
    expect((wrapper.find('input[type="file"]').element as HTMLInputElement).value).toBe('')

    chooseFile(wrapper, pdf())
    await flushPromises()

    expect(wrapper.find('.field-error[role="alert"]').text()).toContain('This file type')
  })

  it('releases the object URL when the component goes away', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const wrapper = mountField()

    chooseFile(wrapper, jpg())
    await flushPromises()
    wrapper.unmount()

    expect(revokeSpy).toHaveBeenCalledWith('blob:preview')
  })

  it('hides the buttons and shows "Uploading photo …" while the photo is on its way', () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    const host = document.createElement('div')
    document.body.appendChild(host)
    const wrapper = mountWithPrimeVue(RecipePhotoField, {
      props: { modelValue: { kind: 'new', file: jpg() }, recipeId: 4, storedPhoto: null, uploading: true },
      attachTo: host,
    })

    expect(wrapper.find('.photo-status').text()).toBe('Uploading photo …')
    expect(buttons(wrapper)).toHaveLength(0)
  })
})