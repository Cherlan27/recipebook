// The recipe photo (#4): layout at every width, the photo on the overview and
// the recipe page, the photo in the form, and the refusal of a too large file.
// The images are drawn on a canvas in the browser; the checks upload what they
// need themselves, so they do not depend on each other (they run in parallel).
import { contrast, sidewaysScroll } from './helpers.mjs'

export default function register(check, { shots }) {
  /** Draws an image in the browser and stores it as the photo of a recipe via the API. */
  const uploadPhoto = async (page, recipeId, width, height) => {
    // The page must be on the app first: a relative fetch needs its origin.
    await page.goto('/')
    return page.evaluate(
      async ({ recipeId, width, height }) => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#4f6b4a'
        ctx.fillRect(0, 0, width, height)
        ctx.fillStyle = '#e6ede2'
        ctx.fillRect(0, 0, Math.floor(width / 2), height)
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'))
        const answer = await fetch(`/api/recipes/${recipeId}/photo`, { method: 'PUT', body: blob })
        return answer.status
      },
      { recipeId, width, height },
    )
  }

  const openOverview = async (page) => {
    await page.goto('/')
    await page.locator('.card').first().waitFor()
  }

  const openDetail = async (page, id) => {
    await page.goto(`/#/recipes/${id}`)
    await page.locator('.hero-bar').waitFor()
  }

  const openEdit = async (page, id) => {
    await page.goto(`/#/recipes/${id}/edit`)
    await page.locator('#name').waitFor()
  }

  // Scenario "Layout at each width" (recipe-ui spec): nothing scrolls sideways
  // and the photo buttons are at least 44 px high, on every page with a photo.
  for (const width of [320, 390, 768, 1280]) {
    check(
      `layout with photos at ${width} px`,
      [true, true, true, true],
      async (page) => {
        await page.setViewportSize({ width, height: 850 })
        // Recipes 1 and 4: no other check depends on their photo being absent.
        await uploadPhoto(page, 1, 1600, 900)
        await uploadPhoto(page, 4, 900, 1600)

        await openOverview(page)
        const overview = await sidewaysScroll(page)

        await openDetail(page, 1)
        await page.locator('.hero-photo img').waitFor()
        const detail = await sidewaysScroll(page)

        await openEdit(page, 4)
        await page.locator('.photo-field').waitFor()
        const form = await sidewaysScroll(page)
        const minHeight = await page
          .locator('.photo-buttons button')
          .evaluateAll((buttons) => Math.min(...buttons.map((button) => button.offsetHeight)))

        await page.screenshot({ path: `${shots}/photo-form-${width}.png`, fullPage: true })
        return [overview === 0, detail === 0, form === 0, minHeight >= 44]
      },
      { width },
    )
  }

  // Scenario "Landscape and portrait photo" (recipe-ui spec): the photo area
  // keeps its fixed height and the photo fills it without distortion.
  check('photo area heights for landscape and portrait', [true, true, true, true, true, true], async (page) => {
    await uploadPhoto(page, 3, 1600, 900)
    await uploadPhoto(page, 4, 900, 1600)

    const heights = { 390: 140, 768: 210, 1280: 240 }
    const results = []
    for (const [viewport, expected] of Object.entries(heights)) {
      await page.setViewportSize({ width: Number(viewport), height: 850 })
      for (const id of [3, 4]) {
        await openDetail(page, id)
        await page.locator('.hero-photo img').waitFor()
        const [frame, image] = await page.locator('.hero-photo, .hero-photo img').evaluateAll((nodes) =>
          nodes.map((node) => ({ height: node.offsetHeight, width: node.offsetWidth })),
        )
        results.push(frame.height === expected && image.height === frame.height && image.width === frame.width)
      }
    }
    return results
  })

  // Scenario "Recipes with and without a photo" (recipe-ui spec).
  check('photos and placeholders on the overview', [true, true, true, true], async (page) => {
    // Recipe 1 gets the photo, recipe 2 stays without one; no other check
    // uploads to recipe 2.
    await uploadPhoto(page, 1, 1600, 900)

    await page.setViewportSize({ width: 1280, height: 850 })
    await openOverview(page)
    const firstHasPhoto = await page.locator('.card').nth(0).locator('.banner img.photo').count()
    const secondHasPlaceholder = await page
      .locator('.card')
      .nth(1)
      .locator('.banner.is-empty .no-photo')
      .count()

    await page.setViewportSize({ width: 390, height: 850 })
    await openOverview(page)
    const firstHasPhotoPhone = await page.locator('.card').nth(0).locator('.banner img.photo').count()
    const secondHiddenOnPhone = await page
      .locator('.card')
      .nth(1)
      .locator('.banner.is-empty')
      .evaluate((banner) => getComputedStyle(banner).display === 'none')

    return [
      firstHasPhoto === 1 && firstHasPhotoPhone === 1,
      secondHasPlaceholder === 1,
      secondHiddenOnPhone,
      // The photo has an empty alternative text, the name is next to it.
      (await page.locator('.card').nth(0).locator('.banner img').getAttribute('alt')) === '',
    ]
  })

  // Scenario "No recipe has a photo" (recipe-ui spec): a listed recipe without
  // a photo shows no photo area at 1280 px. The check filters the list to a
  // recipe it creates itself, so parallel checks cannot add a photo meanwhile.
  check('no photo area when the listed recipe has no photo', [true, 1], async (page) => {
    await page.goto('/')
    const created = await page.evaluate(async () => {
      const answer = await fetch('/api/recipes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nr: 901, name: 'Ohne Foto Zzz', tags: [] }),
      })
      return answer.status
    })
    await page.setViewportSize({ width: 1280, height: 850 })
    await page.goto('/#/?q=Ohne%20Foto%20Zzz')
    await page.locator('.card').first().waitFor()

    const cards = await page.locator('.card').count()
    const banners = await page.locator('.banner').count()
    return [created === 201 && cards === 1 && banners === 0, cards]
  })

  // Scenario "Photo for a new recipe" (recipe-ui spec): the photo is chosen in
  // the form, uploaded with the save, and the detail view shows it.
  check('photo for a new recipe reaches the detail view', ['New photo, not saved yet', 1], async (page) => {
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await page.locator('#name').fill('Foto Test Qqq')

    const status = await page.evaluate(async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 800
      canvas.height = 600
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#b91c1c'
      ctx.fillRect(0, 0, 800, 600)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'))
      const transfer = new DataTransfer()
      transfer.items.add(new File([blob], 'foto.jpg', { type: 'image/jpeg' }))
      const input = document.querySelector('input[type="file"]')
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
      // The status text updates with the next render.
      await new Promise((resolve) => setTimeout(resolve, 100))
      return document.querySelector('.photo-status').textContent
    })

    await page.getByRole('button', { name: 'Create recipe' }).click()
    await page.getByRole('heading', { name: 'Foto Test Qqq' }).waitFor()
    await page.locator('.hero-photo img').waitFor()
    const shown = await page.locator('.hero-photo img').count()
    return [status, shown]
  })

  // Scenario "File too large" (recipe-ui spec): the message has the role alert,
  // names the size, and the focus stays on the choose button.
  check('a file above 15 MB is refused with alert and focus', [true, true, true], async (page) => {
    await uploadPhoto(page, 6, 1600, 900)
    await openEdit(page, 6)
    await page.locator('.photo-field').waitFor()

    const [message, role, focus] = await page.evaluate(async () => {
      const tooLarge = new File([new Uint8Array(16 * 1024 * 1024)], 'gross.jpg', { type: 'image/jpeg' })
      const transfer = new DataTransfer()
      transfer.items.add(tooLarge)
      const input = document.querySelector('input[type="file"]')
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
      await new Promise((resolve) => setTimeout(resolve, 100))
      const error = document.querySelector('.photo-field .field-error')
      return [
        error?.textContent?.trim(),
        error?.getAttribute('role'),
        document.activeElement?.textContent?.trim(),
      ]
    })

    return [
      message === 'This photo is 16 MB. Choose one up to 15 MB.',
      role === 'alert',
      focus === 'Replace photo',
    ]
  })

  // The new texts have a contrast of at least 4.5:1 (recipe-ui spec).
  check('the photo texts are readable (4.5:1)', [true, true, true], async (page) => {
    await uploadPhoto(page, 7, 1600, 900)
    await openEdit(page, 7)
    await page.locator('.photo-field').waitFor()

    const status = await contrast(page.locator('.photo-status'))
    const hint = await contrast(page.locator('.photo-side .hint'))
    const remove = await contrast(page.locator('.btn-remove'))
    return [status >= 4.5, hint >= 4.5, remove >= 4.5]
  })
}