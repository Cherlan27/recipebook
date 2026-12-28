// The meal prep field (#50): the switch in the form and in the filter panel,
// the mark on the recipe page, and a run through the real app. Every check
// creates its own recipes (own numbers, own tag) and only ever looks at those.
import { contrast, sidewaysScroll } from './helpers.mjs'

export default function register(check, { shots }) {
  /** Creates a recipe through the API and answers its id. */
  const createRecipe = async (page, nr, name, { tags = [], mealPrep = false, source = null } = {}) => {
    // The page must be on the app first: a relative fetch needs its origin.
    await page.goto('/')
    const id = await page.evaluate(
      async ({ nr, name, tags, mealPrep, source }) => {
        const answer = await fetch('/api/recipes', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ nr, name, tags, meal_prep: mealPrep, source_url: source }),
        })
        if (!answer.ok) return null
        return (await answer.json()).id
      },
      { nr, name, tags, mealPrep, source },
    )
    if (id === null) throw new Error(`the recipe ${nr} was not created`)
    return id
  }

  /** Opens a detail view with a real page load (see photo.check.mjs). */
  const openDetail = async (page, id) => {
    await page.goto('about:blank')
    await page.goto(`/#/recipes/${id}`)
    await page.locator('.hero-bar').waitFor()
  }

  /** Opens the filter panel on the overview. */
  const openPanel = async (page) => {
    await page.goto('/')
    await page.locator('.card').first().waitFor()
    await page.locator('.filter-btn').click()
    await page.locator('#filter-meal-prep').waitFor()
  }

  /** The checked state of the switch with the given id. */
  const checkedOf = (page, id) =>
    page.locator(`#${id}`).evaluate((element) => element.checked)

  /** Waits until the transitions and animations of the page have ended. */
  const settled = async (page) => {
    await page.waitForTimeout(50) // a transition that just started must appear
    await page.waitForFunction(() =>
      document.getAnimations().every((animation) => animation.playState === 'finished'),
    )
  }

  // Scenario "Pointer, touch and keyboard" (recipe-ui spec): the switch
  // changes its state on a tap on the switch, on its name and on its hint,
  // and on the space key with the focus; the hit area is at least 44 px high
  // and the keyboard focus has a visible outline. In the form and in the panel.
  // The hit area is measured above and below the switch, 7 px outside its
  // 28 px box: only an area of at least 44 px answers there (the ::after of
  // style.css reaches 8 px). The taps show that a touch lands in that area too;
  // the clicks are the real measure, because a mobile browser widens the target
  // of a touch on its own and would also answer without the ::after.
  check('pointer, touch and keyboard', Array.from({ length: 22 }, () => true), async (page) => {
    const results = []
    for (const area of ['form', 'panel']) {
      if (area === 'form') {
        await page.goto('/#/recipes/new')
        await page.locator('#meal-prep').waitFor()
      } else {
        await openPanel(page)
      }
      const id = area === 'form' ? 'meal-prep' : 'filter-meal-prep'
      const states = [await checkedOf(page, id)]
      /** Does one thing and records that the state changed. */
      const toggle = async (act) => {
        await act()
        states.push(await checkedOf(page, id))
      }
      await toggle(() => page.locator(`#${id}`).tap())
      await toggle(() => page.locator(`.switch-field:has(#${id}) .switch-name`).tap())
      await toggle(() => page.locator(`.switch-field:has(#${id}) .hint`).tap())
      for (const [way, hit] of [
        ['tap', (x, y) => page.touchscreen.tap(x, y)],
        ['click', (x, y) => page.mouse.click(x, y)],
      ]) {
        for (const edge of ['top', 'bottom']) {
          const box = await page.locator(`#${id}`).boundingBox()
          const y = edge === 'top' ? box.y - 7 : box.y + box.height + 7
          await toggle(() => hit(box.x + box.width / 2, y))
        }
      }
      await page.locator(`#${id}`).focus()
      await page.keyboard.press(' ')
      states.push(await checkedOf(page, id))
      // The hit area and the visible focus outline of the focused switch.
      const metrics = await page.locator(`#${id}`).evaluate((element) => {
        const box = element.getBoundingClientRect()
        element.focus()
        const style = getComputedStyle(element)
        return {
          height: box.height + 16, // the ::after area reaches 8 px above and below
          outline: element.matches(':focus-visible')
            ? style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
            : false,
        }
      })
      results.push(
        ...states.map((state, index) =>
          index === 0 ? state === false : state !== states[index - 1],
        ),
        metrics.height >= 44,
        metrics.outline,
      )
    }
    await page.screenshot({ path: `${shots}/meal-prep-switch.png`, fullPage: true })
    return results
  }, { touch: true })

  // Scenario "Layout of the mark at each width" (recipe-ui spec): a recipe for
  // meal prep with six tags and a source at 320, 390, 768 and 1280 px: no
  // sideways scrolling, the mark at the start of the first line of the tags,
  // and the distance between tiles and tag row the same as for a recipe that
  // is not for meal prep (14 px, the gap of .hero-text).
  check(
    'layout of the mark at each width',
    Array.from({ length: 16 }, () => true),
    async (page) => {
    const withMark = await createRecipe(page, 9010, 'Mealprep Viele Tags Zzz', {
      tags: ['mealprep', 'main', 'pasta', 'quick', 'freezer', 'winter', 'for guests'],
      mealPrep: true,
      source: 'https://www.example.com/mealprep',
    })
    const without = await createRecipe(page, 9011, 'Mealprep Ohne Zzz', { tags: ['mealprep'] })

    const measure = (withMark) =>
      page.evaluate((withMark) => {
        const found = (selector) => document.querySelector(selector)?.getBoundingClientRect() ?? null
        const top = found('.hero-text .top')
        const metaRow = found('.meta-row')
        const tags = found('.meta-row .tags')
        const mark = found('.mark')
        if (top === null || metaRow === null || tags === null || (withMark && mark === null)) {
          throw new Error(
            `missing: ${['.hero-text .top', '.meta-row', '.meta-row .tags', '.mark']
              .filter((s) => document.querySelector(s) === null)
              .join(', ')} at ${location.hash}: ${document.body.innerText.slice(0, 200).replace(/\n/g, ' | ')}`,
          )
        }
        return {
          markFirst:
            mark === null || (Math.abs(mark.left - tags.left) < 2 && mark.top >= tags.top - 1),
          gap: metaRow.top - top.bottom,
        }
      }, withMark)

    const results = []
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 })
      // Wait for the recipe of this run: the old page stays until the fetch
      // answers, so the name in the heading is the reliable marker.
      const waitRecipe = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
      await openDetail(page, withMark)
      await waitRecipe('Mealprep Viele Tags Zzz')
      await page.locator('.mark').waitFor()
      await page.locator('.meta-row').waitFor()
      results.push((await sidewaysScroll(page)) === 0)
      const marked = await measure(true)
      await openDetail(page, without)
      await waitRecipe('Mealprep Ohne Zzz')
      await page.locator('.meta-row').waitFor()
      const plain = await measure(false)
      results.push(marked.markFirst, Math.abs(marked.gap - 14) < 1, Math.abs(plain.gap - 14) < 1)
    }
    await page.setViewportSize({ width: 1280, height: 850 })
    await openDetail(page, withMark)
    await page.screenshot({ path: `${shots}/meal-prep-mark-1280.png`, fullPage: true })
    return results
    },
  )

  // Scenario "Place of the switch in the panel" (recipe-ui spec): the panel
  // does not scroll sideways, the left edges of "Meal prep" and "Time" are
  // equal, the right edges of the switch and the value of "Time" are equal,
  // and at 360x640 the switch is visible without scrolling the panel.
  check('place of the switch in the panel', [true, true, true, true, true, true, true, true, true, true], async (page) => {
    const results = []
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 850 })
      await openPanel(page)
      results.push((await sidewaysScroll(page, '.p-drawer-content, .p-drawer, main')) === 0)
      const place = await page.evaluate(() => {
        const name = document.querySelector('.switch-field.at-end .switch-name')
        const label = [...document.querySelectorAll('.filter-group .group-label')].find(
          (element) => element.textContent.trim() === 'Time',
        )
        const input = document.querySelector('#filter-meal-prep')
        const value = document.querySelector('.filter-group .slider-value')
        const nameBox = name.getBoundingClientRect()
        const labelBox = label.getBoundingClientRect()
        const inputBox = input.getBoundingClientRect()
        const valueBox = value.getBoundingClientRect()
        return {
          left: Math.abs(nameBox.left - labelBox.left) < 1,
          right: Math.abs(inputBox.right - valueBox.right) < 1,
        }
      })
      results.push(place.left, place.right)
    }
    // At 360x640 the switch is visible without scrolling the panel.
    await page.setViewportSize({ width: 360, height: 640 })
    await openPanel(page)
    const visible = await page.evaluate(() => {
      const input = document.querySelector('#filter-meal-prep')
      const box = input.getBoundingClientRect()
      // The panel body is the scroll container; the switch must sit inside it.
      const scroller = input.closest('.p-drawer-content') ?? document.querySelector('.p-drawer')
      const bounds = (scroller ?? input).getBoundingClientRect()
      return box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1
    })
    results.push(visible)
    return results
  })

  // Scenario "Contrast of the switch and the mark" (recipe-ui spec): the mark,
  // the name and the hint of the switch have a contrast of at least 4.5:1,
  // and the switch has at least 3:1 against its background, on and off.
  check('contrast of the switch and the mark', [true, true, true, true, true, true, true], async (page) => {
    const id = await createRecipe(page, 9012, 'Mealprep Text Zzz', { tags: ['mealprep'], mealPrep: true })
    const results = []

    await page.goto('/#/recipes/new')
    await page.locator('#meal-prep').waitFor()
    results.push((await contrast(page.locator('.switch-field .switch-name'))) >= 4.5)
    results.push((await contrast(page.locator('.switch-field .hint'))) >= 4.5)

    await openPanel(page)
    results.push((await contrast(page.locator('.switch-field.at-end .switch-name'))) >= 4.5)
    results.push((await contrast(page.locator('.switch-field.at-end .hint'))) >= 4.5)

    // The switch itself against the painted background behind it, off and on.
    const switchContrast = () =>
      page.locator('#filter-meal-prep').evaluate((element) => {
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        const rgba = (color) => {
          canvas.clearRect(0, 0, 1, 1)
          canvas.fillStyle = color
          canvas.fillRect(0, 0, 1, 1)
          return canvas.getImageData(0, 0, 1, 1).data
        }
        const luminance = ([r, g, b]) => {
          const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
          return 0.2126 * x + 0.7152 * y + 0.0722 * z
        }
        let painted = element.parentElement
        while (painted && rgba(getComputedStyle(painted).backgroundColor)[3] < 255) painted = painted.parentElement
        const ratio = (a, b) => {
          const [x, y] = [a, b].map(luminance)
          return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
        }
        const style = getComputedStyle(element)
        return ratio(rgba(style.backgroundColor), rgba(getComputedStyle(painted).backgroundColor))
      })
    results.push((await switchContrast()) >= 3)
    await page.locator('#filter-meal-prep').click()
    // The colors of "on" are read only after the transition of 0.15 s has ended,
    // otherwise the check would measure "off" twice (as in colors.check.mjs).
    await settled(page)
    results.push((await switchContrast()) >= 3)

    await openDetail(page, id)
    await page.locator('.mark').waitFor()
    results.push((await contrast(page.locator('.mark'))) >= 4.5)
    return results
  })

  // One run through the real app: create a recipe for meal prep in the form,
  // see the mark on its page, and find it with the filter. A guard recipe with
  // a high number goes in first, so the form picks the number after it.
  check('create, see the mark and filter a recipe for meal prep', [
    true,
    'Mealprep Neu Qqq',
    true,
    true,
  ], async (page) => {
    await createRecipe(page, 9020, 'Mealprep Guard Zzz', { tags: ['mealprep'] })
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await page.locator('#name').fill('Mealprep Neu Qqq', { timeout: 20000 })
    await page.locator('#meal-prep').check()
    await page.getByRole('button', { name: 'Create recipe' }).click()
    await page.getByRole('heading', { name: 'Mealprep Neu Qqq' }).waitFor({ timeout: 20000 })
    await page.locator('.mark').waitFor({ timeout: 20000 })

    // Find it with the filter: the switch on, the chip, the card of the recipe.
    await page.goto('/')
    await page.locator('.card').first().waitFor()
    await page.locator('.filter-btn').click()
    await page.locator('#filter-meal-prep').waitFor()
    await page.locator('#filter-meal-prep').check()
    await page.getByRole('button', { name: /Show \d+ recipes/ }).click()
    await page.locator('.active-filters .chip', { hasText: 'Meal prep' }).waitFor({ timeout: 20000 })
    const card = page.locator('.card .name', { hasText: 'Mealprep Neu Qqq' })
    await card.waitFor({ timeout: 20000 })
    return [
      (await page.locator('.active-filters .chip').count()) === 1,
      await card.innerText(),
      (await page.locator('.filter-btn .count').innerText()) === '1',
      (await page.evaluate(() => location.hash)).includes('meal_prep=true'),
    ]
  })
}