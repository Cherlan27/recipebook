// The recipe photo (#4): layout at every width, the photo on the overview and
// the recipe page, the photo in the form, and the refusal of a too large file.
// The images are drawn on a canvas in the browser.
//
// The checks of one file run in parallel against the same database, so every
// check creates its own recipes (own number, own tag) and only ever looks at
// those: no check depends on a recipe another check may change at the same
// moment. The overview checks filter the list down to their own tag.
import { contrast, sidewaysScroll } from './helpers.mjs'

export default function register(check, { shots }) {
  /** Creates a recipe through the API and answers its id. */
  const createRecipe = async (page, nr, name, tag) => {
    // The page must be on the app first: a relative fetch needs its origin.
    await page.goto('/')
    return page.evaluate(
      async ({ nr, name, tag }) => {
        const answer = await fetch('/api/recipes', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ nr, name, tags: [tag] }),
        })
        if (!answer.ok) return null
        const detail = await answer.json()
        return detail.id
      },
      { nr, name, tag },
    )
  }

  /** Draws an image in the browser and stores it as the photo of a recipe via the API. */
  const uploadPhoto = async (page, recipeId, width, height) => {
    // The page must be on the app first: a relative fetch needs its origin.
    await page.goto('/')
    const status = await page.evaluate(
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
    if (status !== 200) throw new Error(`the photo upload answered ${status}`)
  }

  /**
   * Opens a URL with a real page load. A hash-only change keeps the previous
   * view's DOM until the new data arrives, so a check would count or measure
   * the old page; a fresh load starts with the filtered or new view right away.
   */
  const freshGoto = async (page, url) => {
    await page.goto('about:blank')
    await page.goto(url)
  }

  const openOverviewTagged = async (page, tag) => {
    await freshGoto(page, `/#/?tags=${tag}`)
    await page.locator('.card').first().waitFor()
  }

  const openDetail = async (page, id) => {
    await freshGoto(page, `/#/recipes/${id}`)
    await page.locator('.hero-bar').waitFor()
  }

  const openEdit = async (page, id) => {
    await freshGoto(page, `/#/recipes/${id}/edit`)
    await page.locator('#name').waitFor()
  }

  // Scenario "Layout at each width" (recipe-ui spec): on the overview, the
  // recipe page and the form with a photo, nothing scrolls sideways and the
  // photo buttons are at least 44 px high, at 320, 390, 768 and 1280 px.
  // The result has four values per width: overview, recipe page, form, buttons.
  check(
    'layout with photos at each width',
    [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true],
    async (page) => {
    const landscape = await createRecipe(page, 911, 'Foto Layout Wide Zzz', 'fotolayout')
    const portrait = await createRecipe(page, 912, 'Foto Layout Tall Zzz', 'fotolayout')
    await uploadPhoto(page, landscape, 1600, 900)
    await uploadPhoto(page, portrait, 900, 1600)

    const results = []
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 })

      await openOverviewTagged(page, 'fotolayout')
      const overview = await sidewaysScroll(page)

      await openDetail(page, landscape)
      await page.locator('.hero-photo img').waitFor()
      const detail = await sidewaysScroll(page)

      await openEdit(page, portrait)
      await page.locator('.photo-field').waitFor()
      const form = await sidewaysScroll(page)
      const minHeight = await page
        .locator('.photo-buttons button')
        .evaluateAll((buttons) => Math.min(...buttons.map((button) => button.offsetHeight)))

      await page.screenshot({ path: `${shots}/photo-form-${width}.png`, fullPage: true })
      results.push(overview === 0, detail === 0, form === 0, minHeight >= 44)
    }
    return results
    },
  )

  // Scenario "Landscape and portrait photo" (recipe-ui spec): the photo area
  // keeps its fixed height and the photo fills it without distortion.
  check('photo area heights for landscape and portrait', [true, true, true, true, true, true], async (page) => {
    const landscape = await createRecipe(page, 921, 'Foto Höhe Wide Zzz', 'fotohoehe')
    const portrait = await createRecipe(page, 922, 'Foto Höhe Tall Zzz', 'fotohoehe')
    await uploadPhoto(page, landscape, 1600, 900)
    await uploadPhoto(page, portrait, 900, 1600)

    const heights = { 390: 140, 768: 210, 1280: 240 }
    const results = []
    for (const [viewport, expected] of Object.entries(heights)) {
      await page.setViewportSize({ width: Number(viewport), height: 850 })
      for (const id of [landscape, portrait]) {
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

  // Scenario "Recipes with and without a photo" (recipe-ui spec): the list is
  // filtered to the two recipes of this check, so parallel checks cannot add
  // a photo to the second card meanwhile.
  check('photos and placeholders on the overview', [true, true, true, true, true], async (page) => {
    const withPhoto = await createRecipe(page, 931, 'Foto Unten Zzz', 'fotounten')
    await createRecipe(page, 932, 'Foto Oben Zzz', 'fotounten')
    await uploadPhoto(page, withPhoto, 1600, 900)

    await page.setViewportSize({ width: 1280, height: 850 })
    await openOverviewTagged(page, 'fotounten')
    const cardsAtDesktop = await page.locator('.card').count()
    const firstHasPhoto = await page.locator('.card').nth(0).locator('.banner img.photo').count()
    const secondHasPlaceholder = await page
      .locator('.card')
      .nth(1)
      .locator('.banner.is-empty .no-photo')
      .count()
    // The scenario also says that the names in one row are aligned: the two
    // cards stand side by side at 1280 px and their names share the same line.
    const nameTops = await page
      .locator('.card .head .name')
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top))
    const namesAligned =
      nameTops.length === 2 && Math.abs(nameTops[0] - nameTops[1]) <= 1

    await page.setViewportSize({ width: 390, height: 850 })
    await openOverviewTagged(page, 'fotounten')
    const firstHasPhotoPhone = await page.locator('.card').nth(0).locator('.banner img.photo').count()
    const secondHiddenOnPhone = await page
      .locator('.card')
      .nth(1)
      .locator('.banner.is-empty')
      .evaluate((banner) => getComputedStyle(banner).display === 'none')

    return [
      cardsAtDesktop === 2 && firstHasPhoto === 1 && firstHasPhotoPhone === 1,
      secondHasPlaceholder === 1,
      secondHiddenOnPhone,
      // The photo has an empty alternative text; the name next to it is the link.
      (await page.locator('.card').nth(0).locator('.banner img').getAttribute('alt')) === '',
      namesAligned,
    ]
  })

  // Scenario "No recipe has a photo" (recipe-ui spec): a listed recipe without
  // a photo shows no photo area at 1280 px. The list is filtered to the recipe
  // of this check, so parallel checks cannot add a photo meanwhile.
  check('no photo area when the listed recipe has no photo', [true, 1], async (page) => {
    await createRecipe(page, 941, 'Ohne Foto Zzz', 'fotoohne')
    await page.setViewportSize({ width: 1280, height: 850 })
    await openOverviewTagged(page, 'fotoohne')

    const cards = await page.locator('.card').count()
    const banners = await page.locator('.banner').count()
    return [cards === 1 && banners === 0, cards]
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
    const id = await createRecipe(page, 951, 'Foto Gross Zzz', 'fotogross')
    await uploadPhoto(page, id, 1600, 900)
    await openEdit(page, id)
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

  // Scenario "Preview under the security headers" (recipe-photo design D10):
  // the preview of a chosen file uses a `blob:` address, which the CSP of the
  // app allows for images. The check runs against the real app, so the real
  // headers are in place; a blocked image would not load and the browser would
  // log a CSP error, which fails every check anyway.
  check('the preview works under the security headers', [true, true], async (page) => {
    const id = await createRecipe(page, 971, 'Foto CSP Zzz', 'fotocsp')
    await openEdit(page, id)
    await page.locator('.photo-field').waitFor()

    const [isBlob, loaded] = await page.evaluate(async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 100
      canvas.height = 80
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#b91c1c'
      ctx.fillRect(0, 0, 100, 80)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'))
      const transfer = new DataTransfer()
      transfer.items.add(new File([blob], 'foto.jpg', { type: 'image/jpeg' }))
      const input = document.querySelector('input[type="file"]')
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
      // Wait until the preview img has an address and finished loading.
      const img = await new Promise((resolve) => {
        const check = () => {
          const preview = document.querySelector('.photo-preview img')
          if (preview !== null && preview.complete && preview.src !== '') resolve(preview)
          else setTimeout(check, 50)
        }
        check()
      })
      return [img.src.startsWith('blob:'), img.naturalWidth > 0]
    })

    return [isBlob, loaded]
  })

  // The new texts have a contrast of at least 4.5:1 (recipe-ui spec).
  check('the photo texts are readable (4.5:1)', [true, true, true], async (page) => {
    const id = await createRecipe(page, 961, 'Foto Text Zzz', 'fototext')
    await uploadPhoto(page, id, 1600, 900)
    await openEdit(page, id)
    await page.locator('.photo-field').waitFor()

    const status = await contrast(page.locator('.photo-status'))
    const hint = await contrast(page.locator('.photo-side .hint'))
    const remove = await contrast(page.locator('.btn-remove'))
    return [status >= 4.5, hint >= 4.5, remove >= 4.5]
  })
}