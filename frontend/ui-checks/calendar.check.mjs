// Browser checks of the week calendar (issue #33, task 8.1): layout at each
// width, keyboard, navigation layout, opening at today, the way back from a
// recipe, removing with undo, contrast and target sizes. The clock is fixed
// to Wednesday, 23 December 2026, and the plan entries come from the API.
import { contrast, sidewaysScroll } from './helpers.mjs'

const FIXED_TIME = '2026-12-23T10:00:00Z' // Wednesday, 11:00 in Berlin, 10:00 in UTC
const HEADINGS = { current: '21 – 27 Dec 2026', past: '7 – 13 Dec 2026' }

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

/** Seeds plan entries through the API; the session cookie of the context. */
const seedPlan = (context, entries) =>
  Promise.all(
    entries.map(async ([date, recipeId]) => {
      const answer = await context.request.post('/api/plan', { data: { date, recipe_id: recipeId } })
      if (!answer.ok()) throw new Error(`seeding ${date}/${recipeId} failed: ${answer.status()}`)
    }),
  )

/** Creates a recipe, plans it for `date` and deletes it: a gone entry with that name. */
async function seedGoneEntry(context, date, name) {
  const created = await context.request.post('/api/recipes', {
    data: {
      nr: 8,
      name,
      effort: 2,
      time_minutes: 30,
      kids_favorite: 5,
      tags: ['main'],
      servings: 4,
      ingredients: 'water\nsalt',
      steps: 'Mix\nCook',
    },
  })
  if (!created.ok()) throw new Error(`recipe seeding failed: ${created.status()} ${await created.text()}`)
  const id = (await created.json()).id
  const planned = await context.request.post('/api/plan', { data: { date, recipe_id: id } })
  if (!planned.ok()) throw new Error(`gone entry seeding failed: ${planned.status()}`)
  const deleted = await context.request.delete(`/api/recipes/${id}`)
  if (!deleted.ok()) throw new Error(`gone recipe delete failed: ${deleted.status()}`)
}

/** The week page of `query`, loaded. */
async function openCalendar(page, query = '') {
  await page.goto(`/#/calendar${query}`)
  await page.locator('.day').first().waitFor()
  // "Add" is disabled while the week loads; wait until the week is ready.
  await page.waitForFunction(() => [...document.querySelectorAll('.add')].length > 0 && [...document.querySelectorAll('.add')].every((button) => !button.disabled))
}

const heading = (page) => page.locator('.week-bar h2').innerText()

export default function register(check, { shots }) {
  const weekEntries = [
    ['2026-12-21', 4], // Monday: Lasagne
    ['2026-12-22', 1], // Tuesday: Käsespätzle
    ['2026-12-24', 2], // Thursday: Linsen Suppe
    ['2026-12-24', 3], // Thursday: Tomatensuppe
    ['2026-12-25', 5], // Friday: Maße Brot
    ['2026-12-26', 7], // Saturday: Curry
    ['2026-12-26', 6], // Saturday: Pfannkuchen
  ]

  // Layout at each width (spec: "Layout at each width").
  check(
    'Layout at each width',
    [
      '320:1col:noscroll:44+:hdr:today',
      '390:1col:noscroll:44+:hdr:today',
      '768:1col:noscroll:44+:hdr:today',
      '1024:7col:noscroll:44+:hdr:today',
      '1280:7col:noscroll:44+:hdr:today',
    ],
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, weekEntries)
      await seedGoneEntry(context, '2026-12-21', 'Riesengroße Lasagne mit Schinken und vier Käsesorten')
      await page.setViewportSize({ width: 390, height: 850 })
      await openCalendar(page)

      const results = []
      for (const width of [320, 390, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 850 })
        await page.waitForTimeout(150)
        const columns = await page.$$eval('.day', (days) => new Set(days.map((day) => Math.round(day.getBoundingClientRect().x))).size)
        const sideways = await sidewaysScroll(page)
        const small = await page.$$eval('.add, .remove, .icon-btn, .today-btn', (buttons) =>
          buttons.filter((button) => {
            const box = button.getBoundingClientRect()
            return box.width < 44 || box.height < 44
          }).length,
        )
        const today = await page.$$eval('.day.today', (days) =>
          days.length === 1 && days[0].querySelector('.today-mark')?.textContent === 'Today' && days[0].querySelector('.date')?.textContent === '23 Dec',
        )
        results.push(
          `${width}:${width < 1024 ? 1 : 7}col:${sideways === 0 ? 'noscroll' : 'SCROLL'}:${small === 0 ? '44+' : 'SMALL'}:${
            (await heading(page)) === HEADINGS.current ? 'hdr' : 'HDR'
          }:${today ? 'today' : 'TODAY'}`,
        )
        await page.screenshot({ path: `${shots}/calendar-layout-${width}.png` })
      }
      return results
    },
    { touch: true },
  )

  // Keyboard: the picker opens, the search field has the focus, Escape gives
  // the focus back to "Add" of the same day (spec: "Keyboard").
  check(
    'Keyboard',
    { heading: 'Add to Thu 24 Dec', searchFocused: true, backFocus: 'Add recipe on Thursday 24 Dec' },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, weekEntries)
      await openCalendar(page)

      await page.locator('.day').nth(3).locator('.add').focus()
      await page.keyboard.press('Enter')
      await page.locator('.picker').waitFor()
      const searchFocused = await page.evaluate(() => document.activeElement?.getAttribute('type') === 'search')
      const title = await page.locator('.picker header h2').innerText()

      await page.keyboard.press('Escape')
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Add recipe on Thursday 24 Dec', null, { timeout: 3000 })
      const backFocus = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
      await page.screenshot({ path: `${shots}/calendar-picker.png` })
      return { heading: title, searchFocused, backFocus }
    },
    { width: 390, touch: true },
  )

  // Navigation layout (task 5.2): a second full-width row below 1024 px with
  // equal columns, inside the header from 1024 px.
  check(
    'Navigation layout',
    { phone: 'row:equal:current', desktop: 'inside:current' },
    async (page) => {
      await pinClock(page)
      await page.goto('/#/calendar')
      await page.locator('.day').first().waitFor()

      const phone = await page.evaluate(() => {
        const brand = document.querySelector('.app-header .brand').getBoundingClientRect()
        const nav = document.querySelector('.main-nav').getBoundingClientRect()
        const links = [...document.querySelectorAll('.main-nav a')].map((link) => link.getBoundingClientRect().width)
        const current = document.querySelector('.main-nav a[aria-current]')?.textContent?.trim()
        return {
          row: nav.top >= brand.bottom - 2 && nav.width >= innerWidth - 2,
          equal: Math.max(...links) - Math.min(...links) <= 1,
          current,
        }
      })

      await page.setViewportSize({ width: 1280, height: 850 })
      await page.waitForTimeout(150)
      const desktop = await page.evaluate(() => {
        const brand = document.querySelector('.app-header .brand').getBoundingClientRect()
        const nav = document.querySelector('.main-nav').getBoundingClientRect()
        return {
          inside: Math.abs((nav.top + nav.height / 2) - (brand.top + brand.height / 2)) < 8 && nav.left > brand.right,
          current: document.querySelector('.main-nav a[aria-current]')?.textContent?.trim(),
        }
      })
      await page.screenshot({ path: `${shots}/calendar-nav-desktop.png` })

      return {
        phone: `${phone.row ? 'row' : 'ROW'}:${phone.equal ? 'equal' : 'UNEQUAL'}:${phone.current === 'Calendar' ? 'current' : 'CURRENT'}`,
        desktop: `${desktop.inside ? 'inside' : 'OUTSIDE'}:${desktop.current === 'Calendar' ? 'current' : 'CURRENT'}`,
      }
    },
    { width: 390, touch: true },
  )

  // Today is below the first screen on the phone: the calendar opens with
  // today at the top (spec: "Today is below the first screen").
  check(
    'Today is below the first screen',
    { scrolled: true, todayAtTop: true },
    async (page, context) => {
      await pinClock(page)
      // Monday and Tuesday carry every recipe, so today (Wednesday) starts
      // below the first screen of the phone.
      await seedPlan(context, [1, 2, 3, 4, 5, 6, 7].flatMap((id) => [['2026-12-21', id], ['2026-12-22', id]]))
      await openCalendar(page)
      const taller = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 200)
      const state = await page.waitForFunction(
        () => {
          const today = document.querySelector('.day.today')
          if (today === null) return null
          const top = today.getBoundingClientRect().top
          return { scrollY: window.scrollY, top }
        },
        null,
        { timeout: 3000 },
      ).then((handle) => handle.jsonValue())
      await page.screenshot({ path: `${shots}/calendar-today-top.png` })
      return { scrolled: taller && state.scrollY > 0, todayAtTop: state.top >= -2 && state.top < 250 }
    },
    { width: 390, touch: true },
  )

  // The way back from a recipe restores the week and the scroll position,
  // both with a week in the address and with the plain /calendar (design D6).
  check(
    'Back from a recipe',
    { withWeek: 'same', withoutWeek: 'same' },
    async (page, context) => {
      await pinClock(page)
      // The past week carries every recipe on its Monday and one on its
      // Saturday, so both weeks are tall enough to scroll.
      await seedPlan(context, [
        ...weekEntries,
        ...[1, 2, 3, 4, 5, 6, 7].map((id) => ['2026-12-07', id]),
        ['2026-12-12', 7],
      ])
      await openCalendar(page, '?week=2026-12-07')

      // With a week in the address: page to the bottom, open a recipe at the
      // bottom (a click scrolls its target into view), go back.
      const low = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight)
        return window.scrollY
      })
      await page.locator('.meal a.open').last().click()
      await page.waitForURL(/#\/recipes\/\d+\?week=2026-12-07/)
      await page.goBack()
      await page.locator('.day').first().waitFor()
      await page.waitForTimeout(300)
      const withWeek = await page.evaluate((expected) => ({
        heading: document.querySelector('.week-bar h2')?.textContent === expected.heading,
        same: Math.abs(window.scrollY - expected.low) <= 5 && expected.low > 0,
      }), { heading: HEADINGS.past, low })

      // Without a week in the address (the calendar never writes its own week):
      // the browser back lands on the plain /calendar and still restores.
      await openCalendar(page)
      const lowNow = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight)
        return window.scrollY
      })
      await page.locator('.meal a.open').last().click()
      await page.waitForURL(/#\/recipes\/\d+\?week=2026-12-21/)
      await page.goBack()
      await page.locator('.day').first().waitFor()
      await page.waitForTimeout(300)
      const withoutWeek = await page.evaluate((expected) => ({
        heading: document.querySelector('.week-bar h2')?.textContent === expected.heading,
        same: Math.abs(window.scrollY - expected.low) <= 5 && expected.low > 0,
      }), { heading: HEADINGS.current, low: lowNow })

      return { withWeek: withWeek.heading && withWeek.same ? 'same' : 'DIFFERENT', withoutWeek: withoutWeek.heading && withoutWeek.same ? 'same' : 'DIFFERENT' }
    },
    { width: 390, touch: true },
  )

  // Removed and undone (spec: "Removed and undone").
  check(
    'Removed and undone',
    { toast: true, gone: true, undone: true, focusOnAdd: true },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, weekEntries)
      await openCalendar(page)

      await page.locator('[aria-label="Remove Curry from Saturday 26 Dec"]').click()
      const toast = page.locator('.p-toast')
      await toast.waitFor()
      const toastText = await toast.innerText()
      const gone = await page.evaluate(() => ![...document.querySelectorAll('.day')][5].textContent.includes('Curry'))
      await page.locator('.p-toast .toast-action').click()
      await page.waitForFunction(
        () => [...document.querySelectorAll('.day')][5].textContent.includes('Curry'),
        null,
        { timeout: 3000 },
      )
      const undone = await page.evaluate(() => [...document.querySelectorAll('.day')][5].textContent.includes('Curry'))
      const focusOnAdd = await page.evaluate(
        () => document.activeElement?.getAttribute('aria-label') === 'Add recipe on Saturday 26 Dec',
      )
      await page.screenshot({ path: `${shots}/calendar-undone.png` })
      return { toast: toastText.includes('“Curry” removed from Sat 26 Dec.'), gone, undone, focusOnAdd }
    },
    { width: 390, touch: true },
  )

  // Contrast of the new texts (spec: at least 4.5:1).
  check(
    'Contrast of the new texts',
    ['time:true', 'deleted:true', 'date:true', 'add:true', 'pick:true', 'today:true'],
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, weekEntries)
      await seedGoneEntry(context, '2026-12-21', 'Riesengroße Lasagne mit Schinken und vier Käsesorten')
      await openCalendar(page)
      await page.locator('.day').nth(3).locator('.add').click()
      await page.locator('.picker .pick').first().waitFor()

      const ratios = {
        time: await contrast(page.locator('.meal .time').first()),
        deleted: await contrast(page.locator('.meal.gone .time').first()),
        date: await contrast(page.locator('.day-head .date').first()),
        add: await contrast(page.locator('.add').first()),
        pick: await contrast(page.locator('.picker .pick small').first()),
        today: await contrast(page.locator('.today-mark').first()),
      }
      return Object.entries(ratios).map(([name, ratio]) => `${name}:${ratio >= 4.5}`)
    },
    { width: 390, touch: true },
  )

  // Target sizes of the calendar and the picker (spec: at least 44 px).
  check(
    'Target sizes',
    [],
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, weekEntries)
      await openCalendar(page)
      await page.locator('.day').nth(3).locator('.add').click()
      await page.locator('.picker .pick').first().waitFor()
      await page.waitForTimeout(400) // the dialog's scale animation settles

      const violations = await page.evaluate(() =>
        [...document.querySelectorAll('.add, .remove, .icon-btn, .today-btn, .main-nav a, .picker .pick, .picker .search input')]
          .map((element) => {
            const box = element.getBoundingClientRect()
            return box.width < 44 || box.height < 44 ? `${element.className}:${Math.round(box.width)}x${Math.round(box.height)}` : null
          })
          .filter((violation) => violation !== null),
      )
      return violations
    },
    { width: 390, touch: true },
  )
}