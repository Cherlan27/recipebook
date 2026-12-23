// Browser checks of the Christmas greeting (#38): the real modal dialog, its
// layout, contrast and motion. jsdom sees none of this.
import { password } from './accounts.mjs'
import { contrast, route, sidewaysScroll } from './helpers.mjs'
import { recipes } from './recipes.mjs'

const CHRISTMAS = [2026, 11, 24, 12]
const DAY_BEFORE = [2026, 11, 23, 12]
const SIZES = [[320, 568], [390, 844], [568, 320], [1280, 850]]

export default function register(check, { shots }) {
  const on = (name, expected, run, options) => check(name, expected, run, { date: CHRISTMAS, ...options })

  const greeting = (page) => page.getByRole('dialog', { name: 'Hoho, Merry Christmas' })
  const greetings = (page) => page.locator('dialog.greeting').count()
  const button = (page, name) => page.getByRole('button', { name })
  const mute = (page) => button(page, 'Don’t show again today')

  /** Opens recipe 5 and waits until the page behind the greeting has loaded. */
  const openRecipe = async (page) => {
    await page.goto('/#/recipes/5')
    await page.locator('h1', { hasText: recipes[4].name }).waitFor()
  }
  const focused = (page) =>
    page.evaluate(() => {
      const element = document.activeElement
      if (element === document.body) return 'nothing'
      return element.closest('dialog.greeting') ? element.textContent.trim() : `the page: ${element.outerHTML}`
    })

  on('login page without it, then above the wanted page', [0, true, true, '/recipes/5'], async (page) => {
    await page.goto('/#/recipes/5')
    await page.locator('.login-card').waitFor()
    const onLogin = await greetings(page)
    await page.locator('#login-username').fill('Anna')
    await page.locator('#login-password').fill(password)
    await page.keyboard.press('Enter')
    await greeting(page).waitFor()
    await page.locator('h1', { hasText: recipes[4].name }).waitFor()
    return [onLogin, await greeting(page).isVisible(), await focused(page) === 'Continue', route(page)]
  }, { user: null, consoleErrors: /401/ })

  on('modal, "Continue" focused, Tab stays out of the page', [true, 'Continue', [], 'Continue'], async (page) => {
    await openRecipe(page)
    const modal = await greeting(page).evaluate((dialog) => dialog.matches(':modal'))
    const atStart = await focused(page)
    const escaped = []
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      const where = await focused(page)
      if (where.startsWith('the page')) escaped.push(where)
    }
    await button(page, 'Continue').focus()
    // A script of the page behind cannot take the focus either.
    await page.evaluate(() => document.querySelector('.app-header a').focus())
    return [modal, atStart, escaped, await focused(page)]
  })

  on('the page behind does not scroll', [true, 0], async (page) => {
    await page.setViewportSize({ width: 390, height: 500 })
    await page.goto('/#/')
    await page.locator('.card').first().waitFor()
    const scrollable = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)
    await page.mouse.move(195, 250)
    await page.mouse.wheel(0, 600)
    await page.keyboard.press('PageDown')
    await page.waitForTimeout(300)
    return [scrollable, await page.evaluate(() => scrollY)]
  })

  const closing = {
    '"Continue"': (page) => button(page, 'Continue').click(),
    Escape: (page) => page.keyboard.press('Escape'),
    'a click on an empty place': (page) => page.mouse.click(20, 200),
    'a click on the Santa': (page) => page.locator('.santa').click(),
    'a tap on an empty place': (page) => page.touchscreen.tap(20, 200),
    'a tap on the Santa': (page) => page.locator('.santa').tap(),
    '"Don’t show again today"': (page) => mute(page).click(),
  }
  for (const [way, close] of Object.entries(closing)) {
    const touch = way.startsWith('a tap')
    on(`closed by ${way}`, [0, '/recipes/5', true], async (page) => {
      await openRecipe(page)
      await greeting(page).waitFor()
      await close(page)
      await page.locator('dialog.greeting').waitFor({ state: 'detached' })
      // Usable: the recipe's heading is what a pointer hits at its place.
      const hit = await page.locator('h1', { hasText: recipes[4].name }).evaluate((h1) => {
        const box = h1.getBoundingClientRect()
        return h1.contains(document.elementFromPoint(box.x + 5, box.y + box.height / 2))
      })
      return [await greetings(page), route(page), hit]
    }, touch ? { width: 390, touch: true } : {})
  }

  for (const [width, height] of SIZES) {
    on(`layout at ${width} x ${height}`, [true, 0, [], true, false, true], async (page) => {
      await page.setViewportSize({ width, height })
      await openRecipe(page)
      await greeting(page).waitFor()
      const box = await greeting(page).boundingBox()
      const covers = box.x === 0 && box.y === 0 && box.width === width && box.height === height
      const sideways = await sidewaysScroll(page, 'dialog.greeting')
      const parts = {
        santa: page.locator('.santa'),
        heading: page.locator('#greeting-title'),
        continue: button(page, 'Continue'),
        mute: mute(page),
      }
      const boxes = {}
      for (const [name, locator] of Object.entries(parts)) boxes[name] = await locator.boundingBox()
      const hidden = Object.entries(boxes)
        .filter(([, b]) => b.x < 0 || b.y < 0 || b.x + b.width > width || b.y + b.height > height)
        .map(([name, b]) => `${name} ${JSON.stringify(b)}`)
      const { continue: a, mute: b } = boxes
      const highEnough = a.height >= 44 && b.height >= 44
      const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
      const inCorner = width - (b.x + b.width) <= 16 && height - (b.y + b.height) <= 16
      await page.screenshot({ path: `${shots}/greeting-${width}x${height}.png`, animations: 'disabled' })
      return [covers, sideways, hidden, highEnough, overlap, inCorner]
    })
  }

  on('contrast of the texts', [true, true, true], async (page) => {
    await openRecipe(page)
    const ratios = []
    for (const locator of [page.locator('#greeting-title'), button(page, 'Continue'), mute(page)]) {
      ratios.push((await contrast(locator)) >= 4.5)
    }
    return ratios
  })

  /** For head and mouth: how long each animation runs in total, in ms. */
  const animations = (page) =>
    page.evaluate(() =>
      ['.santa', '.santa-mouth'].map((part) =>
        document.querySelector(part).getAnimations().map((a) => a.effect.getComputedTiming().endTime),
      ),
    )

  on('the Santa laughs for at most 5 seconds', [[true], [true]], async (page) => {
    await openRecipe(page)
    await greeting(page).waitFor()
    return (await animations(page)).map((ends) => ends.map((end) => end > 0 && end <= 5000))
  })
  on('no motion with reduced motion', [[], []], async (page) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openRecipe(page)
    await greeting(page).waitFor()
    return animations(page)
  })

  check('no greeting on 23 December', 0, async (page) => {
    await openRecipe(page)
    return greetings(page)
  }, { date: DAY_BEFORE })

  on('comes back after a reload', [0, 1], async (page) => {
    await openRecipe(page)
    await button(page, 'Continue').click()
    // The dialog's "close" event comes a task after the click.
    await page.locator('dialog.greeting').waitFor({ state: 'detached' })
    const closed = await greetings(page)
    await page.reload()
    await greeting(page).waitFor()
    return [closed, await greetings(page)]
  })

  on('stays away after a reload when turned off for today', 0, async (page) => {
    await openRecipe(page)
    await mute(page).click()
    await page.locator('dialog.greeting').waitFor({ state: 'detached' })
    await page.reload()
    await page.locator('h1', { hasText: recipes[4].name }).waitFor()
    return greetings(page)
  })
}
