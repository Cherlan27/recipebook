// The recipe menu "⋯" (issue #54): opening, closing by keyboard, mouse and
// touch, the focus after the confirmation, the layout at each width and the
// readability of the entry. Screenshots at 390 and 1280 px serve the manual
// comparison with docs/design/issue-54-quiet-delete/.
import { contrast, openDeleteConfirmation, sidewaysScroll } from './helpers.mjs'

const FIXED_TIME = '2026-12-23T10:00:00Z' // Wednesday, 11:00 in Berlin, 10:00 in UTC

/** Fakes the date so "today" is the 23 December 2026 on every machine. */
async function pinClock(page) {
  await page.addInitScript((fixed) => {
    const RealDate = Date
    const frozen = RealDate.parse(fixed)
    class FixedDate extends RealDate {
      constructor(...args) {
        super(...(args.length === 0 ? [frozen] : args))
      }
      static now() {
        return frozen
      }
    }
    window.Date = FixedDate
  }, FIXED_TIME)
}

const more = (page) => page.getByRole('button', { name: 'More actions' })
const entry = (page) => page.getByRole('menuitem', { name: 'Delete recipe' })

/**
 * Opens the detail view with a real page load and waits for the menu button.
 * A hash-only goto keeps the old page, e.g. an open dialog over the menu.
 * `query` is the hash query, e.g. `?week=2026-12-23` for the way back.
 */
async function openDetail(page, query = '') {
  await page.goto('about:blank')
  await page.goto(`/#/recipes/1${query}`)
  await more(page).waitFor()
}

/** The state of the page around the menu, measured in the browser. */
const menuState = (page) =>
  page.evaluate(() => {
    const moreButton = document.querySelector('button[aria-label="More actions"]')
    const menu = document.querySelector('.menu')
    const menuitem = document.querySelector('[role="menuitem"]')
    const active = document.activeElement
    const dialog = document.querySelector('.p-dialog')
    return {
      menuOpen: menu !== null,
      focusOnEntry: menuitem !== null && active === menuitem,
      expanded: moreButton?.getAttribute('aria-expanded') === 'true',
      openBackground: getComputedStyle(moreButton).backgroundColor,
      focusOnMore: active === moreButton,
      focusAfterMore:
        active !== moreButton &&
        moreButton !== null &&
        (moreButton.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      // The confirmation is gone when it is out of the DOM or not painted.
      noDialog: dialog === null || dialog.getBoundingClientRect().height === 0,
    }
  })

export default function register(check, { shots }) {
  // Scenario "Open the menu" (recipe-ui spec): mouse, touch and keyboard open
  // the menu with the focus on the entry; "⋯" shows the open background and
  // says it is expanded; Enter on the entry opens the confirmation.
  check(
    'Open the menu',
    [true, true, true],
    async (page) => {
      const results = []
      for (const way of ['mouse', 'touch', 'keyboard']) {
        await openDetail(page)
        if (way === 'mouse') await more(page).click()
        else if (way === 'touch') await more(page).tap()
        else {
          await more(page).focus()
          await page.keyboard.press('Enter')
        }
        await entry(page).waitFor()
        const state = await menuState(page)
        // Enter on the focused entry opens the confirmation (spec).
        await page.keyboard.press('Enter')
        await page.locator('.p-dialog').waitFor()
        results.push(
          state.menuOpen &&
            state.focusOnEntry &&
            state.expanded &&
            state.openBackground === 'rgb(230, 237, 226)' &&
            (await page.locator('.p-dialog').count()) > 0,
        )
        // The case ends with the confirmation open; the next case reloads.
      }
      return results
    },
    { width: 390, touch: true },
  )

  // Scenario "Close the menu by keyboard": Escape closes and focuses "⋯";
  // Tab closes and the focus moves on from "⋯"; no confirmation opens.
  check(
    'Close the menu by keyboard',
    [true, true],
    async (page) => {
      const results = []
      // Escape.
      await openDetail(page)
      await more(page).click()
      await entry(page).waitFor()
      await page.keyboard.press('Escape')
      await page.locator('.menu').waitFor({ state: 'detached' })
      const escaped = await menuState(page)
      results.push(escaped.focusOnMore && escaped.noDialog)
      // Tab: the browser moves the focus on from "⋯" itself.
      await openDetail(page)
      await more(page).click()
      await entry(page).waitFor()
      await page.keyboard.press('Tab')
      await page.locator('.menu').waitFor({ state: 'detached' })
      const tabbed = await menuState(page)
      results.push(tabbed.focusAfterMore && tabbed.noDialog)
      return results
    },
    { width: 390, touch: true },
  )

  // Scenario "Close the menu by mouse or touch": a second press on "⋯" and a
  // press on plain text outside close the menu; no confirmation opens.
  check(
    'Close the menu by mouse or touch',
    [true, true, true, true],
    async (page) => {
      const results = []
      const runs = [
        ['mouse', 'more'],
        ['touch', 'more'],
        ['mouse', 'text'],
        ['touch', 'text'],
      ]
      for (const [way, target] of runs) {
        await openDetail(page)
        if (way === 'mouse') await more(page).click()
        else await more(page).tap()
        await entry(page).waitFor()
        if (target === 'more') {
          if (way === 'mouse') await more(page).click()
          else await more(page).tap()
        } else {
          const title = page.getByRole('heading', { level: 1 })
          if (way === 'mouse') await title.click()
          else await title.tap()
        }
        await page.locator('.menu').waitFor({ state: 'detached' })
        const state = await menuState(page)
        results.push(!state.menuOpen && state.noDialog)
      }
      return results
    },
    { width: 390, touch: true },
  )

  // Scenario "Focus after the confirmation" (recipe-ui spec): nine cases, the
  // three ways into the menu (mouse, touch, keyboard) with the three ways
  // out ("Keep recipe", Escape and a failed delete). The failed delete gets
  // a 500 from the route. The checks wait for states, never for a time.
  check(
    'Focus after the confirmation',
    Array.from({ length: 9 }, () => true),
    async (page) => {
      const results = []
      for (const way of ['mouse', 'touch', 'keyboard']) {
        for (const outcome of ['keep', 'escape', 'failed']) {
          await openDetail(page)
          if (way === 'mouse') await more(page).click()
          else if (way === 'touch') await more(page).tap()
          else {
            await more(page).focus()
            await page.keyboard.press('Enter')
          }
          await entry(page).waitFor()
          if (way === 'mouse') await entry(page).click()
          else if (way === 'touch') await entry(page).tap()
          else await page.keyboard.press('Enter')
          await page.locator('.p-dialog').waitFor()
          if (outcome === 'failed') {
            await page.route('**/api/recipes/1', async (intercepted) => {
              if (intercepted.request().method() === 'DELETE') await intercepted.fulfill({ status: 500, body: '' })
              else await intercepted.continue()
            })
          }
          if (outcome === 'keep') await page.getByRole('button', { name: 'Keep recipe' }).click()
          else if (outcome === 'escape') await page.keyboard.press('Escape')
          else await page.getByRole('button', { name: 'Delete recipe' }).click()
          // Wait for the states: the dialog is gone and the focus is on "⋯".
          await page.locator('.p-dialog').waitFor({ state: 'hidden' })
          await page.waitForFunction(
            () => document.activeElement?.getAttribute('aria-label') === 'More actions',
          )
          const state = await menuState(page)
          results.push(state.focusOnMore && state.noDialog)
          if (outcome === 'failed') await page.unroute('**/api/recipes/1')
        }
      }
      return results
    },
    { width: 390, touch: true, consoleErrors: /status of 5\d\d/ },
  )

  // Scenario "Layout of the recipe menu" (recipe-ui spec): "Edit" keeps its
  // natural width and stands with "⋯" at the right edge, 8 px apart; the
  // targets are at least 44 px high, "⋯" is 44 px wide, the menu is inside
  // the window and the page does not scroll sideways. "Calendar" stays on
  // one line at 320 px without the old narrow-phone rule.
  check(
    'Layout of the recipe menu',
    [true, true, true, true],
    async (page) => {
      const results = []
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 850 })
        // `?week=` makes the back link read "Calendar", the case of the review.
        await openDetail(page, '?week=2026-12-23')
        const closed = await page.evaluate(() => {
          const actions = document.querySelector('.detail-actions')
          const edit = actions.querySelector('a.btn')
          const moreButton = document.querySelector('button[aria-label="More actions"]')
          const back = document.querySelector('a.back')
          const bar = document.querySelector('.hero-bar')
          const editBox = edit.getBoundingClientRect()
          const moreBox = moreButton.getBoundingClientRect()
          const actionsBox = actions.getBoundingClientRect()
          // "Edit" keeps its natural width: it is compared with its own
          // max-content width, not with the sum of the row's parts. The flex
          // basis goes to auto, else a stretched "flex: 1" would ignore the
          // width and the comparison would match itself.
          const prevStyle = edit.getAttribute('style')
          edit.style.flex = '0 0 auto'
          edit.style.width = 'max-content'
          const naturalWidth = edit.getBoundingClientRect().width
          if (prevStyle === null) edit.removeAttribute('style')
          else edit.setAttribute('style', prevStyle)
          // The lines of the back link are counted over its own text with a
          // Range; the flex box of the link is always one rect.
          const text = Array.from(back.childNodes).find(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim() !== '',
          )
          const range = document.createRange()
          range.selectNodeContents(text)
          const backLines = range.getClientRects().length
          return {
            natural: Math.abs(editBox.width - naturalWidth) <= 1,
            apart: Math.abs(moreBox.left - editBox.right - 8) <= 1,
            rightEdge: Math.abs(actionsBox.right - bar.getBoundingClientRect().right) <= 1,
            moreWide: Math.round(moreBox.width) === 44,
            targets: editBox.height >= 44 && moreBox.height >= 44,
            backCalendar: back.textContent.trim() === 'Calendar',
            backOneLine: backLines === 1,
          }
        })
        const closedSideways = await sidewaysScroll(page, '.hero-bar, .hero-text')
        await more(page).click()
        await entry(page).waitFor()
        const opened = await page.evaluate(() => {
          const menu = document.querySelector('.menu')
          const menuitem = document.querySelector('[role="menuitem"]')
          const menuBox = menu.getBoundingClientRect()
          return {
            inside: menuBox.left >= 0 && menuBox.right <= innerWidth,
            entryHigh: menuitem.getBoundingClientRect().height >= 44,
          }
        })
        const openSideways = await sidewaysScroll(page, '.hero-bar, .hero-text')
        await page.keyboard.press('Escape')
        results.push(
          Object.values(closed).every(Boolean) &&
            Object.values(opened).every(Boolean) &&
            closedSideways === 0 &&
            openSideways === 0,
        )
      }
      return results
    },
  )

  // Scenario "Menu entry is readable" (recipe-ui spec): the text contrast of
  // the entry is at least 4.5:1, when the menu is open and under the pointer.
  check(
    'Menu entry is readable',
    [true, true],
    async (page) => {
      await openDetail(page)
      await more(page).click()
      await entry(page).waitFor()
      const idle = await contrast(entry(page))
      await entry(page).hover()
      const hovered = await contrast(entry(page))
      return [idle >= 4.5, hovered >= 4.5]
    },
  )

  // Task 2.5: screenshots of the recipe page, the open menu and the
  // confirmation at 390 and 1280 px, with a recipe that has a photo, tags, a
  // source and a planned day, for the comparison with the mockups.
  check(
    'Screenshots for the mockup comparison',
    [true, true],
    async (page) => {
      await pinClock(page)
      // A recipe with tags, a source and a photo, planned for Tue 5 Jan 2027.
      await page.goto('/')
      const id = await page.evaluate(async () => {
        const answer = await fetch('/api/recipes', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            nr: 90,
            name: 'Menu Shot Zzz',
            tags: ['main', 'pasta'],
            servings: 4,
            ingredients: 'water\nsalt',
            steps: 'Mix\nCook',
            source_url: 'https://www.chefkoch.de/',
          }),
        })
        if (!answer.ok) return null
        const detail = await answer.json()
        const canvas = document.createElement('canvas')
        canvas.width = 1200
        canvas.height = 800
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#4f6b4a'
        ctx.fillRect(0, 0, 1200, 800)
        ctx.fillStyle = '#e6ede2'
        ctx.fillRect(0, 0, 600, 800)
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'))
        const photo = await fetch(`/api/recipes/${detail.id}/photo`, { method: 'PUT', body: blob })
        if (photo.status !== 200) return null
        const planned = await fetch('/api/plan', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ date: '2027-01-05', recipe_id: detail.id }),
        })
        return planned.ok ? detail.id : null
      })
      if (id === null) return [false, false]

      const results = []
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 850 })
        // A real page load: the previous width ends with the dialog open.
        await page.goto('about:blank')
        await page.goto(`/#/recipes/${id}`)
        await more(page).waitFor()
        await page.locator('.plan-row').waitFor()
        await page.screenshot({ path: `${shots}/recipe-menu-detail-${width}.png`, fullPage: true })
        await more(page).click()
        await entry(page).waitFor()
        await page.screenshot({ path: `${shots}/recipe-menu-open-${width}.png`, fullPage: true })
        // The menu is open for the screenshot; a press on "⋯" would close it.
        await page.keyboard.press('Escape')
        await openDeleteConfirmation(page)
        await page.locator('.p-dialog .p-dialog-content').waitFor()
        // Wait for the states of the shot: the opening animation is over and
        // the dialog is fully painted.
        await page.waitForFunction(() =>
          document.getAnimations().every((animation) => animation.playState === 'finished'),
        )
        await page.screenshot({ path: `${shots}/recipe-menu-delete-${width}.png`, fullPage: true })
        results.push(true)
      }
      return results
    },
  )
}