// The recipe source (#44): layout at every width, the distances without a
// source, the contrast, the source in the form and the refusal of a text
// that is no web address. Every check creates its own recipes (own number,
// own tag) and only ever looks at those.
import { contrast, sidewaysScroll } from './helpers.mjs'

const LONG_DOMAIN = 'https://rezepte-aus-omas-alter-landkueche.kochen-und-backen.example.com'

export default function register(check, { shots }) {
  /** Creates a recipe through the API and answers its id. */
  const createRecipe = async (page, nr, name, tags, sourceUrl) => {
    // The page must be on the app first: a relative fetch needs its origin.
    await page.goto('/')
    const id = await page.evaluate(
      async ({ nr, name, tags, sourceUrl }) => {
        const answer = await fetch('/api/recipes', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ nr, name, tags, source_url: sourceUrl }),
        })
        if (!answer.ok) return null
        const detail = await answer.json()
        return detail.id
      },
      { nr, name, tags, sourceUrl },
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

  // Scenario "Layout of the source at each width" (recipe-ui spec): a short
  // domain, six tags and a domain of more than 60 characters at 320, 390, 768
  // and 1280 px: no sideways scrolling, the link at least 44 px high, a source
  // on the line of the tags when it fits and below them otherwise, without an
  // overlap; a wide domain is cut with "…" and the icon stays visible.
  // The expected rule per width and recipe, stated per cell (review R3):
  // 'sameLine' beside the tags, 'below' under them, 'cut' cut with "…" when
  // wider than the line. The measured values agreed with the recipe-ui spec
  // at every width before they were written down here.
  const rules = {
    short: { 320: 'sameLine', 390: 'sameLine', 768: 'sameLine', 1280: 'sameLine' },
    manyTags: { 320: 'below', 390: 'below', 768: 'sameLine', 1280: 'sameLine' },
    long: { 320: 'cut', 390: 'cut', 768: 'sameLine', 1280: 'sameLine' },
  }
  // Per width and recipe: no sideways scroll, a 44 px target, no overlap,
  // the expected rule, and the icon inside the window.
  const layoutExpected = [320, 390, 768, 1280].flatMap((width) =>
    ['short', 'manyTags', 'long'].flatMap((key) => [
      true,
      true,
      true,
      rules[key][width],
      true,
    ]),
  )
  check('layout of the source at each width', layoutExpected, async (page) => {
    const recipes = {
      short: await createRecipe(page, 981, 'Quelle Kurz Zzz', ['quelle'], 'https://www.chefkoch.de/'),
      manyTags: await createRecipe(
        page,
        982,
        'Quelle Viele Tags Zzz',
        ['main', 'pasta', 'quick', 'for guests', 'freezer', 'winter'],
        'https://www.chefkoch.de/',
      ),
      long: await createRecipe(page, 983, 'Quelle Lange Domain Zzz', ['quelle'], LONG_DOMAIN),
    }

    const results = []
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 })
      for (const key of ['short', 'manyTags', 'long']) {
        await openDetail(page, recipes[key])
        await page.locator('.source a').waitFor()
        const sideways = await sidewaysScroll(page)
        const measured = await page.evaluate(() => {
          const link = document.querySelector('.source a')
          const linkBox = link.getBoundingClientRect()
          const overlap = (a, b) =>
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
          const tags = document.querySelector('.meta-row .tags')
          const tagsBox = tags.getBoundingClientRect()
          const domain = document.querySelector('.source .domain')
          const icon = document.querySelector('.source a svg')
          const iconBox = icon.getBoundingClientRect()
          const style = getComputedStyle(domain)
          const widerThanLine = domain.scrollWidth > domain.clientWidth
          const cut = widerThanLine && style.textOverflow === 'ellipsis' && style.overflow === 'hidden'
          const sameLine =
            Math.abs((linkBox.top + linkBox.bottom) / 2 - (tagsBox.top + tagsBox.bottom) / 2) < 4
          const below = linkBox.top >= tagsBox.bottom - 1
          return {
            height: linkBox.height,
            overlaps: overlap(linkBox, tagsBox),
            rule: cut ? 'cut' : sameLine ? 'sameLine' : below ? 'below' : 'broken',
            iconInside: iconBox.width > 0 && iconBox.right <= window.innerWidth,
          }
        })
        results.push(
          sideways === 0,
          measured.height >= 44,
          !measured.overlaps,
          measured.rule,
          measured.iconInside,
        )
      }
    }
    await page.setViewportSize({ width: 1280, height: 850 })
    await openDetail(page, recipes.long)
    await page.screenshot({ path: `${shots}/source-long-domain-1280.png`, fullPage: true })
    return results
  })

  // Scenario "Recipe without a source" (recipe-ui spec): no "Source" and no
  // link to another page, and the distances tiles→tags and tags→plan row are
  // the 14 px of the app without this feature. The second recipe has neither
  // tags nor a source: no meta row at all, and tiles→plan row is 14 px.
  check('recipe without a source keeps its distances', [14, 14, 0, 14, 0, 0], async (page) => {
    const id = await createRecipe(page, 984, 'Quelle Ohne Zzz', ['quelle'])
    const idNothing = await createRecipe(page, 987, 'Quelle Ohne Alles Zzz', [])
    await page.setViewportSize({ width: 1280, height: 850 })
    await openDetail(page, id)

    const distances = await page.evaluate(() => {
      const top = document.querySelector('.hero-text .top').getBoundingClientRect()
      const tags = document.querySelector('.meta-row .tags').getBoundingClientRect()
      const plan = document.querySelector('.plan-row').getBoundingClientRect()
      return [tags.top - top.bottom, plan.top - tags.bottom]
    })
    const sources = await page.locator('.source').count()
    const outside = await page.locator('a[target="_blank"]').count()

    await openDetail(page, idNothing)
    const nothing = await page.evaluate(() => {
      const top = document.querySelector('.hero-text .top').getBoundingClientRect()
      const plan = document.querySelector('.plan-row').getBoundingClientRect()
      return {
        gap: plan.top - top.bottom,
        metaRow: document.querySelector('.meta-row') !== null,
        links: document.querySelectorAll('.source, a[target="_blank"]').length,
      }
    })
    return [...distances, sources + outside, nothing.gap, nothing.metaRow ? 1 : 0, nothing.links]
  })

  // Scenario "Contrast of the source" (recipe-ui spec): the label "Source",
  // the link and the hint have a contrast of at least 4.5:1.
  check('the source texts are readable (4.5:1)', [true, true, true, true], async (page) => {
    const id = await createRecipe(page, 985, 'Quelle Text Zzz', ['quelle'], 'https://www.chefkoch.de/')
    await page.setViewportSize({ width: 1280, height: 850 })
    await openDetail(page, id)

    const label = await contrast(page.locator('.source-label'))
    const link = await contrast(page.locator('.source a'))
    await page.goto('/#/recipes/new')
    await page.locator('#source').waitFor()
    const hint = await contrast(page.locator('#source-hint'))
    const sourceLabel = await contrast(page.locator('label[for="source"]'))
    return [label >= 4.5, link >= 4.5, hint >= 4.5, sourceLabel >= 4.5]
  })

  // Scenario "Recipe with a source is created" (recipe-ui spec): the form sends
  // the trimmed text, the server completes the scheme, and the detail view
  // links to the completed address. A guard recipe with a high number goes in
  // first, so the form picks the number after it and never races the fixed
  // numbers of the other checks of this file.
  check('a recipe with a source is created from the form', ['https://www.example.com/soup', 'example.com'], async (page) => {
    await createRecipe(page, 990, 'Quelle Guard Zzz', ['quelle'])
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await page.locator('#name').fill('Quelle Neu Qqq', { timeout: 20000 })
    await page.locator('#source').fill(' www.example.com/soup ', { timeout: 20000 })
    await page.getByRole('button', { name: 'Create recipe' }).click()
    await page.getByRole('heading', { name: 'Quelle Neu Qqq' }).waitFor({ timeout: 20000 })
    await page.locator('.source a').waitFor()
    return [
      await page.locator('.source a').getAttribute('href'),
      await page.locator('.source .domain').innerText(),
    ]
  })

  // Scenario "Source is refused" (recipe-ui spec): the message appears under
  // "Source" and in the summary, whose link leads to the field; the field is
  // marked as invalid and all entered values stay.
  // The same guard recipe keeps this form off the fixed numbers of the other
  // checks; the refused source answers the 422 the check expects.
  check(
    'a source that is no web address is refused',
    [true, true, true, true, 'Quelle Abgelehnt Qqq', 'Omas Kochbuch, Seite 12'],
    async (page) => {
    const message = 'This is not a web address. Enter only the address, for example www.example.com/soup.'
    await createRecipe(page, 992, 'Quelle Guard Zzz', ['quelle'])
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await page.locator('#name').fill('Quelle Abgelehnt Qqq', { timeout: 20000 })
    // The tag goes in by clicking the suggestion; Enter could submit the form.
    await page.locator('#tags').fill('quelle', { timeout: 20000 })
    const option = page.locator('.p-autocomplete-option').first()
    await option.waitFor({ timeout: 20000 })
    await option.click()
    await page.locator('#source').fill('Omas Kochbuch, Seite 12', { timeout: 20000 })
    await page.getByRole('button', { name: 'Create recipe' }).click({ timeout: 20000 })
    const alert = page.locator('.alert')
    await alert.waitFor({ timeout: 20000 })

    const summaryFocused = await page.evaluate(
      () => document.activeElement === document.querySelector('.alert'),
    )
    await alert.locator('a[href="#source"]').click({ timeout: 20000 })
    const [fieldFocused, invalid, errorText, nameValue, sourceValue] = await page.evaluate(() => [
      document.activeElement === document.getElementById('source'),
      document.getElementById('source')?.getAttribute('aria-invalid'),
      document.getElementById('source-error')?.textContent ?? '',
      document.getElementById('name')?.value,
      document.getElementById('source')?.value,
    ])
    return [summaryFocused, fieldFocused, invalid === 'true', errorText.includes(message), nameValue, sourceValue]
    },
    { consoleErrors: /status of 422/ },
  )

  // The keyboard focus on the source link is visible (recipe-ui spec).
  check('the keyboard focus on the source link is visible', [true, true], async (page) => {
    const id = await createRecipe(page, 986, 'Quelle Fokus Zzz', ['quelle'], 'https://www.chefkoch.de/')
    await page.setViewportSize({ width: 1280, height: 850 })
    await openDetail(page, id)
    // The focus starts at the menu "⋯" beside "Edit" (issue #54): Tab from
    // there reaches the source link, as the Tab from the old "Delete" button did.
    await page.getByRole('button', { name: 'More actions' }).focus()
    await page.keyboard.press('Tab')
    return page.evaluate(() => {
      const link = document.activeElement
      if (!(link instanceof HTMLAnchorElement) || link.closest('.source') === null) return [false, false]
      const style = getComputedStyle(link)
      return [link.matches(':focus-visible'), style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0]
    })
  })
}