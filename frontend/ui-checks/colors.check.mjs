// Colors of the sage palette (#32, ADR-14): the preset really reaches the
// PrimeVue components, no color of the old palette is left, text and controls
// stay readable, and an error does not depend on color alone.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { contrast, openDeleteConfirmation } from './helpers.mjs'

/** The approved tab icon of the mockups, with normalized line endings. */
const APPROVED_FAVICON = readFileSync(
  fileURLToPath(new URL('../../docs/design/issue-32-sage-colors/favicon.svg', import.meta.url)),
  'utf8',
).replace(/\r\n/g, '\n')

/** The eleven old preset values plus the old --ground and --line. */
const OLD_PALETTE = [
  '#fff7ed', '#ffedd5', '#fed7aa', '#fdba74', '#fb923c', '#f97316',
  '#ea580c', '#c2410c', '#9a3412', '#7c2d12', '#431407',
  '#faf7f2', '#ede5da',
]

/** A hex color as the computed-style form "rgb(r, g, b)". */
const toRgb = (hex) => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`

/** WCAG contrast between two computed "rgb(r, g, b)" colors. */
const ratio = (first, second) => {
  const luminance = (color) => {
    const [r, g, b] = color.match(/\d+/g).slice(0, 3).map((value) => {
      const x = Number(value) / 255
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [a, b] = [luminance(first), luminance(second)]
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** How many elements paint a color of the old palette (text, background, border, outline). */
const scanOldPalette = (page) =>
  page.evaluate(
    (old) => {
      const props = [
        'color',
        'backgroundColor',
        'borderTopColor',
        'borderRightColor',
        'borderBottomColor',
        'borderLeftColor',
        'outlineColor',
      ]
      let hits = 0
      for (const element of document.querySelectorAll('*')) {
        const style = getComputedStyle(element)
        for (const prop of props) {
          if (old.includes(style[prop].replace(/\s+/g, ' '))) hits += 1
        }
      }
      return hits
    },
    OLD_PALETTE.map(toRgb),
  )

/** Waits until a hover transition or a dialog animation has ended. */
const settled = async (page) => {
  await page.waitForTimeout(50) // a transition that hover just started must appear
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState === 'finished'),
  )
}

export default function register(check) {
  check('PrimeVue renders the sage primary color', ['#4f6b4a', '#3d5439', '#4f6b4a'], async (page) => {
    await page.goto('/')
    await page.locator('.card').first().waitFor()
    return page.evaluate(() => {
      const style = getComputedStyle(document.documentElement)
      return ['--p-primary-color', '--p-primary-hover-color', '--p-focus-ring-color'].map((name) =>
        style.getPropertyValue(name).trim().toLowerCase(),
      )
    })
  })
  check('no orange is left in the app', 0, async (page) => {
    // Overview with a hovered card.
    await page.goto('/')
    await page.locator('.card').first().waitFor()
    await page.locator('.card').first().hover()
    await settled(page)
    let hits = await scanOldPalette(page)
    // The filter panel with a selected quick tag.
    await page.getByRole('button', { name: /Filters/ }).click()
    await page.locator('.filter-drawer .opt').first().waitFor()
    await page.locator('.filter-drawer .opt').first().click()
    await page.waitForTimeout(400) // the color transition of .opt
    hits += await scanOldPalette(page)
    // A detail view.
    await page.goto('/#/recipes/1')
    await page.getByRole('button', { name: 'More actions' }).waitFor()
    hits += await scanOldPalette(page)
    // The open menu (issue #54).
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem').waitFor()
    hits += await scanOldPalette(page)
    await page.keyboard.press('Escape')
    // The delete dialog, after its opening animation.
    await openDeleteConfirmation(page)
    await settled(page)
    hits += await scanOldPalette(page)
    // The recipe form.
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    hits += await scanOldPalette(page)
    return hits
  })
  check('no orange is left on the login page', 0, async (page) => {
    await page.goto('/#/login')
    await page.locator('.login-card').waitFor()
    return scanOldPalette(page)
  }, { user: null })
  check('text and controls are readable', [true, true, true, true, true, true], async (page) => {
    // Tag and number badge on the overview.
    await page.goto('/')
    await page.locator('.card').first().waitFor()
    const tag = (await contrast(page.locator('.tags .tag').first())) >= 4.5
    const badge = (await contrast(page.locator('.badge').first())) >= 4.5
    // A selected quick tag in the filter panel.
    await page.getByRole('button', { name: /Filters/ }).click()
    await page.locator('.filter-drawer .opt').first().waitFor()
    await page.locator('.filter-drawer .opt').first().click()
    await page.waitForTimeout(400) // the color transition of .opt
    const quickTag = (await contrast(page.locator(".opt[aria-pressed='true']").first())) >= 4.5
    // A form field: text contrast and the border against the field.
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    const field = (await contrast(page.locator('#name'))) >= 4.5
    const [border, fieldBackground] = await page
      .locator('#name')
      .evaluate((element) => [getComputedStyle(element).borderTopColor, getComputedStyle(element).backgroundColor])
    const fieldBorder = ratio(border, fieldBackground) >= 3
    // A primary button.
    const button = (await contrast(page.getByRole('button', { name: 'Create recipe' }))) >= 4.5
    return [tag, badge, quickTag, field, fieldBorder, button]
  })
  check('a disabled stepper button looks inactive', [true, true, true], async (page) => {
    // Recipe 6 (Pfannkuchen) has kids' favorite 10, so "More" is disabled.
    await page.goto('/#/recipes/6/edit')
    await page.locator('#kids').waitFor()
    return page.evaluate(() => {
      const more = document.querySelector(".stepper [aria-label='More']")
      const less = document.querySelector(".stepper [aria-label='Less']")
      return [
        more.disabled === true,
        getComputedStyle(more).borderTopColor === 'rgb(225, 231, 220)', // --line
        getComputedStyle(less).borderTopColor === 'rgb(125, 139, 120)', // --field-border
      ]
    })
  })
  check('hover is visible on secondary and text buttons', ['rgb(230, 237, 226)', 'rgb(230, 237, 226)'], async (page) => {
    // "Edit" in a detail view is .btn-secondary, "Cancel" in the form is .btn-text.
    await page.goto('/#/recipes/1')
    await page.getByRole('link', { name: 'Edit' }).waitFor()
    await page.getByRole('link', { name: 'Edit' }).hover()
    await settled(page)
    const edit = await page.getByRole('link', { name: 'Edit' }).evaluate((el) => getComputedStyle(el).backgroundColor)
    await page.goto('/#/recipes/new')
    await page.getByRole('button', { name: 'Cancel' }).waitFor()
    await page.getByRole('button', { name: 'Cancel' }).hover()
    await settled(page)
    const cancel = await page.getByRole('button', { name: 'Cancel' }).evaluate((el) => getComputedStyle(el).backgroundColor)
    return [edit, cancel]
  })
  check('the suggestion chosen with the arrow keys is visible', [true, true, true], async (page) => {
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    const input = page.locator('.tag-input input')
    await input.click()
    await input.pressSequentially('m')
    await page.locator('.p-autocomplete-option').first().waitFor()
    await input.press('ArrowDown')
    await page.waitForTimeout(100)
    const focused = page.locator('.p-autocomplete-option.p-focus')
    await focused.waitFor()
    const [onlyOne, othersPlain] = await page.evaluate(() => {
      const soft = 'rgb(230, 237, 226)'
      const options = [...document.querySelectorAll('.p-autocomplete-option')]
      const chosen = options.filter((option) => option.classList.contains('p-focus'))
      return [
        chosen.length === 1 && getComputedStyle(chosen[0]).backgroundColor === soft,
        options.filter((option) => !option.classList.contains('p-focus')).every((option) => getComputedStyle(option).backgroundColor !== soft),
      ]
    })
    const countReadable = (await contrast(page.locator('.p-autocomplete-option.p-focus .uses'))) >= 4.5
    return [onlyOne, othersPlain, countReadable]
  })
  check('the browser tab shows the sage icon', true, async (page) => {
    const served = (await (await page.request.get('/favicon.svg')).text()).replace(/\r\n/g, '\n')
    return served.trim() === APPROVED_FAVICON.trim()
  })
  check('errors do not depend on color alone', [true, true, true], async (page) => {
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await page.getByRole('button', { name: 'Create recipe' }).click()
    await page.locator('#name-error').waitFor()
    return page.evaluate(() => {
      const icon = document.querySelector('#name-error svg')
      const rect = icon?.getBoundingClientRect()
      return [
        getComputedStyle(document.querySelector('#name')).borderTopColor === 'rgb(185, 28, 28)',
        (document.querySelector('#name-error')?.innerText ?? '').trim().length > 0,
        icon !== null &&
          icon.getAttribute('aria-hidden') === 'true' &&
          rect.width > 0 &&
          rect.height > 0 &&
          getComputedStyle(icon).flexShrink === '0',
      ]
    })
  })
  /** Measures a toast: background, text contrast, icon contrast, close button and border. */
  const toastReadability = async (page, severity) => {
    const toast = page.locator(`.p-toast-message-${severity}`).first()
    await toast.waitFor()
    await settled(page) // the colors are measured after the opening animation
    const colors = await toast.evaluate((element) => {
      const style = getComputedStyle(element)
      return {
        background: style.backgroundColor,
        text: getComputedStyle(element.querySelector('.p-toast-summary')).color,
        icon: getComputedStyle(element.querySelector('.p-toast-message-icon')).color,
        close: getComputedStyle(element.querySelector('.p-toast-close-button')).color,
        border: style.borderTopColor,
      }
    })
    return [
      colors.background === 'rgb(15, 23, 42)', // --heading, as in the mockup
      ratio(colors.text, colors.background) >= 4.5,
      ratio(colors.icon, colors.background) >= 3,
      colors.close === 'rgb(255, 255, 255)',
      colors.border === 'rgba(0, 0, 0, 0)', // no colored border
    ]
  }
  check('toasts are readable', Array(10).fill(true), async (page) => {
    // The success toast after a save.
    await page.goto('/#/recipes/new')
    await page.locator('#name').fill('Toast readability')
    await page.getByRole('button', { name: 'Create recipe' }).click()
    const success = await toastReadability(page, 'success')
    // The error toast after a delete that fails: the route answers with 500,
    // so nothing is deleted and the recipe stays.
    await page.goto('/#/recipes/1')
    await page.getByRole('button', { name: 'More actions' }).waitFor()
    await page.route('**/api/recipes/1', async (intercepted) => {
      if (intercepted.request().method() === 'DELETE') await intercepted.fulfill({ status: 500, body: '' })
      else await intercepted.continue()
    })
    await openDeleteConfirmation(page)
    await page.getByRole('button', { name: 'Delete recipe' }).click()
    const error = await toastReadability(page, 'error')
    return [...success, ...error]
  }, { consoleErrors: /status of 5\d\d/ })
}