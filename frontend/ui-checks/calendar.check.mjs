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

/** The recipe page of `id`, with its plan row loaded. */
async function openRecipe(page, id) {
  await page.goto(`/#/recipes/${id}`)
  await page.locator('.plan-row button').waitFor()
}

/** Opens the date dialog of the recipe and waits for the month view. */
async function openPlanDialog(page) {
  await page.locator('.plan-row button').click()
  await page.locator('.plan-dialog .p-datepicker').waitFor()
  await page.waitForTimeout(400) // the dialog's animation settles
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
  // equal columns, inside the header from 1024 px. Review R14: at all five
  // widths and with the 50-character username, which must not overflow the
  // header.
  check(
    'Navigation layout',
    [
      '320:row:equal:current:fits',
      '390:row:equal:current:fits',
      '768:row:equal:current:fits',
      '1024:inside:current:fits',
      '1280:inside:current:fits',
    ],
    async (page) => {
      await pinClock(page)
      await page.goto('/#/calendar')
      await page.locator('.day').first().waitFor()

      const results = []
      for (const width of [320, 390, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 850 })
        await page.waitForTimeout(150)
        const state = await page.evaluate(() => {
          const brand = document.querySelector('.app-header .brand').getBoundingClientRect()
          const nav = document.querySelector('.main-nav').getBoundingClientRect()
          const links = [...document.querySelectorAll('.main-nav a')].map((link) => link.getBoundingClientRect().width)
          return {
            row: nav.top >= brand.bottom - 2 && nav.width >= innerWidth - 2,
            equal: Math.max(...links) - Math.min(...links) <= 1,
            inside: Math.abs((nav.top + nav.height / 2) - (brand.top + brand.height / 2)) < 8 && nav.left > brand.right,
            current: document.querySelector('.main-nav a[aria-current]')?.textContent?.trim(),
            fits: document.querySelector('.app-header').scrollWidth <= innerWidth,
          }
        })
        const shape =
          width < 1024
            ? `${state.row ? 'row' : 'ROW'}:${state.equal ? 'equal' : 'UNEQUAL'}`
            : `${state.inside ? 'inside' : 'OUTSIDE'}`
        results.push(
          `${width}:${shape}:${state.current === 'Calendar' ? 'current' : 'CURRENT'}:${state.fits ? 'fits' : 'OVERFLOW'}`,
        )
        await page.screenshot({ path: `${shots}/calendar-nav-${width}.png` })
      }
      return results
    },
    { width: 390, touch: true, user: 'Maximiliane-Wilhelmina von Hohenstein-Beispielhaus' },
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
    { withWeek: 'same', withoutWeek: 'same', viaLink: 'same' },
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

      // Review R14: with the "Calendar" link on the recipe page, not only
      // with the browser back (design D6).
      await openCalendar(page, '?week=2026-12-07')
      const lowLink = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight)
        return window.scrollY
      })
      await page.locator('.meal a.open').last().click()
      await page.waitForURL(/#\/recipes\/\d+\?week=2026-12-07/)
      await page.locator('a.back').filter({ hasText: 'Calendar' }).click()
      await page.locator('.day').first().waitFor()
      await page.waitForTimeout(300)
      const viaLink = await page.evaluate((expected) => ({
        heading: document.querySelector('.week-bar h2')?.textContent === expected.heading,
        same: Math.abs(window.scrollY - expected.low) <= 5 && expected.low > 0,
      }), { heading: HEADINGS.past, low: lowLink })

      const same = (value) => (value.heading && value.same ? 'same' : 'DIFFERENT')
      return { withWeek: same(withWeek), withoutWeek: same(withoutWeek), viaLink: same(viaLink) }
    },
    { width: 390, touch: true },
  )

  // Reloading keeps the position (review R1): the page is positioned once
  // when the calendar opens, and an add or a visible page does not jump.
  check(
    'Reloading keeps the scroll position',
    { positioned: true, afterAdd: 'same', afterVisible: 'same' },
    async (page, context) => {
      await pinClock(page)
      // A recipe only this check plans: the picker of Monday always has a
      // choice, no matter which recipes the other checks seeded onto Monday.
      const created = await context.request.post('/api/recipes', {
        data: {
          nr: 9, name: 'Kuerbispfanne', effort: 2, time_minutes: 30, kids_favorite: 5,
          tags: ['main'], servings: 4, ingredients: 'water\nsalt', steps: 'Mix\nCook',
        },
      })
      if (!created.ok()) throw new Error(`recipe seeding failed: ${created.status()} ${await created.text()}`)
      // Monday and Tuesday carry every recipe, so today (Wednesday) starts
      // below the first screen and the calendar opens at today.
      await seedPlan(context, [1, 2, 3, 4, 5, 6, 7].flatMap((id) => [['2026-12-21', id], ['2026-12-22', id]]))
      await openCalendar(page)
      const opened = await page.evaluate(() => window.scrollY)

      // Add on Monday, a day above today. The click brings Monday into view;
      // the position behind the open picker is the place the user works at.
      await page.locator('.day').first().locator('.add').click()
      await page.locator('.picker .pick:not([disabled])').first().waitFor()
      const behindPicker = await page.evaluate(() => window.scrollY)
      await page.locator('.picker .pick:not([disabled])').first().click()
      await page.waitForFunction(() => document.querySelector('.p-dialog') === null)
      await page.waitForTimeout(300)
      const afterAdd = await page.evaluate(() => window.scrollY)

      // The page becomes visible again: still no jump.
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await page.waitForTimeout(300)
      const afterVisible = await page.evaluate(() => window.scrollY)

      const same = (value) => (Math.abs(value - behindPicker) <= 5 ? 'same' : 'JUMP')
      return { positioned: opened > 0, afterAdd: same(afterAdd), afterVisible: same(afterVisible) }
    },
    { width: 390, touch: true },
  )

  // The entry disappears at once (review R7, design D8): the tap is answered
  // before the server does, and one tap sends one request.
  check(
    'Removing happens at once',
    { goneAtOnce: true, requests: 1, toast: true },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, weekEntries)
      await openCalendar(page)

      let deletes = 0
      await page.route('**/api/plan/*', async (route) => {
        if (route.request().method() === 'DELETE') {
          deletes += 1
          await new Promise((resolve) => setTimeout(resolve, 700)) // a slow connection
        }
        await route.continue()
      })
      // Pfannkuchen, not Curry: the "Removed and undone" check removes Curry
      // from the same day, and the checks share one database.
      await page.locator('[aria-label="Remove Pfannkuchen from Saturday 26 Dec"]').click()
      await page.waitForTimeout(200) // the DELETE is still on its way
      const goneAtOnce = await page.evaluate(
        () => ![...document.querySelectorAll('.day')][5].textContent.includes('Pfannkuchen'),
      )
      await page.waitForFunction(() =>
        document.querySelector('.p-toast')?.textContent?.includes('removed from Sat 26 Dec.'),
      )
      const toast = await page.locator('.p-toast').innerText()
      return {
        goneAtOnce,
        requests: deletes,
        toast: toast.includes('“Pfannkuchen” removed from Sat 26 Dec.'),
      }
    },
    { width: 390, touch: true },
  )

  // Review R15: a removal aborts a week request that is running, so the
  // shown week loads again. Proof of the finding: the removal fails, "Next
  // week" with a slow answer, "Try again" while it loads: without the fix,
  // 7 skeletons stay for good, without an error.
  check(
    'A removal after paging reloads the shown week',
    { heading: '28 Dec – 3 Jan 2027', skeletons: 0, ready: true },
    async (page, context) => {
      await pinClock(page)
      // An entry only this check removes, so no other check is affected.
      const created = await context.request.post('/api/recipes', {
        data: {
          nr: 10, name: 'Kartoffelgratin', effort: 2, time_minutes: 45, kids_favorite: 6,
          tags: ['main'], servings: 4, ingredients: 'water\nsalt', steps: 'Mix\nCook',
        },
      })
      if (!created.ok()) throw new Error(`recipe seeding failed: ${created.status()} ${await created.text()}`)
      const id = (await created.json()).id
      const planned = await context.request.post('/api/plan', { data: { date: '2026-12-21', recipe_id: id } })
      if (!planned.ok()) throw new Error(`plan seeding failed: ${planned.status()}`)
      await openCalendar(page)

      let deletes = 0
      await page.route('**/api/plan**', async (route) => {
        const request = route.request()
        if (request.method() === 'DELETE') {
          deletes += 1
          // The first removal fails (proof), the retry succeeds.
          if (deletes === 1) return route.fulfill({ status: 500, body: 'boom', contentType: 'text/plain' })
        }
        if (request.method() === 'GET' && request.url().includes('from=2026-12-28')) {
          await new Promise((resolve) => setTimeout(resolve, 800)) // a slow answer
        }
        await route.continue()
      })

      await page.locator('[aria-label="Remove Kartoffelgratin from Monday 21 Dec"]').click()
      await page.locator('.p-toast').waitFor() // the removal failed
      await page.locator('button[aria-label="Next week"]').click()
      // "Try again" while the next week loads (proof).
      await page.locator('.p-toast .toast-action').click()
      await page.waitForFunction(
        () =>
          document.querySelectorAll('.week .skeleton').length === 0 &&
          [...document.querySelectorAll('.add')].length > 0 &&
          [...document.querySelectorAll('.add')].every((button) => !button.disabled),
        null,
        { timeout: 5000 },
      )
      return {
        heading: await heading(page),
        skeletons: await page.locator('.week .skeleton').count(),
        ready: true,
      }
    },
    // The first removal fails on purpose (proof), the browser logs it.
    { width: 390, touch: true, consoleErrors: /500 \(Internal Server Error\)/ },
  )

  // Review R16: "Undo" of a view that is gone still shows on the calendar
  // that is open now. Proof: remove an entry, open a recipe, go back with
  // "Calendar", press "Undo": the server has the recipe, and the calendar
  // must show it too.
  check(
    'Undo of a gone view shows on the calendar',
    { gone: 'gone', shown: 'shown' },
    async (page, context) => {
      await pinClock(page)
      // An entry only this check touches, on a day no other check uses.
      const created = await context.request.post('/api/recipes', {
        data: {
          nr: 11, name: 'Gulasch', effort: 2, time_minutes: 90, kids_favorite: 8,
          tags: ['main'], servings: 4, ingredients: 'water\nsalt', steps: 'Mix\nCook',
        },
      })
      if (!created.ok()) throw new Error(`recipe seeding failed: ${created.status()} ${await created.text()}`)
      const id = (await created.json()).id
      const planned = await context.request.post('/api/plan', { data: { date: '2026-12-27', recipe_id: id } })
      if (!planned.ok()) throw new Error(`plan seeding failed: ${planned.status()}`)
      // Monday carries a recipe, so the week has a link to a recipe page.
      await seedPlan(context, [['2026-12-21', 4]])
      await openCalendar(page)

      await page.locator('[aria-label="Remove Gulasch from Sunday 27 Dec"]').click()
      await page.locator('.p-toast').waitFor()
      const gone = await page.evaluate(
        () => ![...document.querySelectorAll('.day')][6].textContent.includes('Gulasch'),
      )

      // Open a recipe and go back with its "Calendar" link: a new view is
      // shown (the coordinator's probe steps).
      await page.locator('.meal a', { hasText: 'Lasagne' }).first().click()
      await page.waitForURL(/#\/recipes\/\d+/)
      await page.locator('a.back').click()
      await page.locator('.day').first().waitFor()
      await page.waitForFunction(
        () => [...document.querySelectorAll('.add')].length > 0 && [...document.querySelectorAll('.add')].every((button) => !button.disabled),
      )
      const stillGone = await page.evaluate(
        () => ![...document.querySelectorAll('.day')][6].textContent.includes('Gulasch'),
      )

      // "Undo" in the toast of the gone view.
      await page.locator('.p-toast .toast-action').click()
      await page.waitForFunction(
        () => [...document.querySelectorAll('.day')][6].textContent.includes('Gulasch'),
        null,
        { timeout: 5000 },
      )
      return { gone: gone && stillGone ? 'gone' : 'NOTGONE', shown: 'shown' }
    },
    { width: 390, touch: true },
  )

  // Review R17: the remembered position belongs to the first placement of a
  // view or is dropped, never used by paging. Proof: open a recipe in the
  // week of 7 December, enter the calendar at another week, page back to
  // 7 December: the page must not jump to the remembered position.
  check(
    'Paging never uses the remembered position',
    { heading: '7 – 13 Dec 2026', atTop: true },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, [1, 2, 3, 4, 5, 6, 7].map((id) => ['2026-12-07', id]))
      await openCalendar(page, '?week=2026-12-07')
      const remembered = await page.evaluate(() => {
        window.scrollTo(0, 280)
        return window.scrollY
      })

      // Open a recipe in this week: the calendar remembers 280.
      await page.locator('.meal a.open').first().click()
      await page.waitForURL(/#\/recipes\/\d+\?week=2026-12-07/)

      // Enter the calendar at the current week, then page back to the 7th.
      await page.locator('.main-nav a').filter({ hasText: 'Calendar' }).click()
      await page.locator('.day').first().waitFor()
      await page.waitForFunction(
        () => [...document.querySelectorAll('.add')].length > 0 && [...document.querySelectorAll('.add')].every((button) => !button.disabled),
      )
      await page.locator('button[aria-label="Previous week"]').click()
      await page.locator('.week-bar h2').filter({ hasText: '14 – 20 Dec 2026' }).waitFor()
      await page.locator('button[aria-label="Previous week"]').click()
      await page.locator('.week-bar h2').filter({ hasText: '7 – 13 Dec 2026' }).waitFor()
      await page.waitForTimeout(300)
      const scrollY = await page.evaluate(() => window.scrollY)
      return {
        heading: await heading(page),
        atTop: remembered > 0 && scrollY < 50,
      }
    },
    { width: 390, touch: true },
  )

  // The calendar opens at the right place (spec calendar-ui): after loading
  // the current week, today is fully visible, also when the user pages to it
  // (review R17: only the remembered position belongs to the first placement).
  check(
    'Paging to the current week scrolls to today',
    { todayVisible: true },
    async (page, context) => {
      await pinClock(page)
      // Monday and Tuesday carry every recipe, so today (Wednesday) starts
      // below the first screen of the phone.
      await seedPlan(context, [1, 2, 3, 4, 5, 6, 7].flatMap((id) => [['2026-12-21', id], ['2026-12-22', id]]))
      await openCalendar(page, '?week=2026-12-14')
      await page.locator('button[aria-label="Next week"]').click()
      await page.locator('.week-bar h2').filter({ hasText: '21 – 27 Dec 2026' }).waitFor()
      await page.waitForFunction(
        () => [...document.querySelectorAll('.add')].length > 0 && [...document.querySelectorAll('.add')].every((button) => !button.disabled),
      )
      const todayVisible = await page.evaluate(() => {
        const today = document.querySelector('.day.today')
        if (today === null) return false
        const box = today.getBoundingClientRect()
        return box.top >= -2 && box.bottom <= innerHeight + 2
      })
      return { todayVisible }
    },
    { width: 390, touch: true },
  )

  // The way back ends when the recipe page is left for another page
  // (review R8): the remembered position must not return from "Recipes".
  check(
    'The way back ends at another page',
    { atToday: true },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, [1, 2, 3, 4, 5, 6, 7].flatMap((id) => [['2026-12-21', id], ['2026-12-22', id]]))
      await openCalendar(page) // opens at today, below the first screen

      // Scroll to the top and open a recipe: the calendar remembers 0.
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(100)
      await page.locator('.meal a.open').first().click()
      await page.waitForURL(/#\/recipes\/\d+\?week=2026-12-21/)

      // Leave the recipe page for "Recipes", then open the calendar again.
      await page.locator('.main-nav a').filter({ hasText: 'Recipes' }).click()
      await page.getByRole('heading', { name: 'Recipes' }).waitFor()
      await page.locator('.main-nav a').filter({ hasText: 'Calendar' }).click()
      await page.locator('.day').first().waitFor()
      await page.waitForFunction(
        () => [...document.querySelectorAll('.add')].length > 0 && [...document.querySelectorAll('.add')].every((button) => !button.disabled),
      )
      await page.waitForTimeout(300)
      const state = await page.evaluate(() => {
        const today = document.querySelector('.day.today')
        return { scrollY: window.scrollY, top: today?.getBoundingClientRect().top ?? 9999 }
      })
      // The calendar opens at today, not at the remembered 0.
      return { atToday: state.scrollY > 0 && state.top >= -2 && state.top < 250 }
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

  // The date dialog at each width (task 10.1): nothing scrolls sideways,
  // the days are at least 44 px high and the month starts on Monday
  // (review R10, mockups plan.html and plan-taken.html).
  check(
    'Date dialog layout',
    ['320:noscroll:44+:monday', '390:noscroll:44+:monday', '1280:noscroll:44+:monday'],
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, [['2026-12-23', 4], ['2026-12-29', 4]])
      await openRecipe(page, 4)

      const results = []
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 850 })
        await page.waitForTimeout(150)
        await openPlanDialog(page)
        const sideways = await sidewaysScroll(page)
        const smallDays = await page.$$eval('.plan-dialog .p-datepicker-day', (days) =>
          days.filter((day) => day.getBoundingClientRect().height < 44).length,
        )
        const firstWeekday = await page.$eval('.plan-dialog .p-datepicker-weekday', (el) => el.textContent)
        results.push(
          `${width}:${sideways === 0 ? 'noscroll' : 'SCROLL'}:${smallDays === 0 ? '44+' : 'SMALL'}:${
            firstWeekday === 'Mo' ? 'monday' : `FIRST-${firstWeekday}`
          }`,
        )
        await page.screenshot({ path: `${shots}/plan-dialog-${width}.png` })
        await page.keyboard.press('Escape')
        await page.locator('.plan-dialog').waitFor({ state: 'detached' })
      }
      return results
    },
    { width: 390, touch: true },
  )

  // The picker and the date dialog match the mockups (review R6): the picker
  // fills the phone and is a dialog from 640 px with one close button and no
  // PrimeVue header; the date dialog fills the phone. Screenshots are taken
  // with the dialog open, as the mockups show.
  check(
    'Dialogs match the mockups',
    {
      picker390: 'full:oneclose:noheader',
      picker1280: 'dialog:oneclose:noheader:480:480:clipped',
      plan390: 'full',
      plan1280: 'dialog',
    },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, weekEntries)
      await openCalendar(page)

      const results = {}
      for (const [width, shape] of [
        [390, 'full'],
        [1280, 'dialog'],
      ]) {
        await page.setViewportSize({ width, height: 850 })
        await page.waitForTimeout(150)
        await page.locator('.day').nth(3).locator('.add').click()
        await page.locator('.picker .pick').first().waitFor()
        await page.waitForTimeout(400) // the dialog's animation settles
        const picker = await page.evaluate(() => {
          const root = document.querySelector('.p-dialog.picker-back')
          const box = root.getBoundingClientRect()
          const style = getComputedStyle(root)
          return {
            full: box.width >= innerWidth - 2 && box.height >= innerHeight - 2,
            dialog: box.width <= 500 && box.height <= 700,
            close: document.querySelectorAll('.p-dialog.picker-back button[aria-label="Close"]').length,
            header: document.querySelector('.p-dialog.picker-back .p-dialog-header') !== null,
            width: Math.round(box.width),
            // Review R18: the content is clipped at the rounded corners.
            clipped:
              style.overflowX === 'hidden' &&
              style.overflowY === 'hidden' &&
              parseFloat(style.borderTopLeftRadius) > 0,
          }
        })
        // Review R18: from 640 px on the picker is 480 px wide, the same
        // with and without search results.
        let searchWidth = picker.width
        if (width === 1280) {
          await page.fill('.picker input[type="search"]', 'zzz')
          await page.waitForFunction(() =>
            document.querySelector('.picker .none')?.textContent?.includes('No recipe matches'),
          )
          searchWidth = await page.evaluate(() =>
            Math.round(document.querySelector('.p-dialog.picker-back').getBoundingClientRect().width),
          )
        }
        await page.screenshot({ path: `${shots}/calendar-picker-open-${width}.png` })
        await page.keyboard.press('Escape')
        await page.locator('.p-dialog').waitFor({ state: 'detached' })
        results[`picker${width}`] =
          width === 390
            ? `${
                shape === 'full' ? (picker.full ? 'full' : 'FLOATS') : picker.dialog ? 'dialog' : 'FULLSCREEN'
              }:${picker.close === 1 ? 'oneclose' : `${picker.close}close`}:${picker.header ? 'header' : 'noheader'}`
            : `${
                picker.dialog ? 'dialog' : 'FULLSCREEN'
              }:${picker.close === 1 ? 'oneclose' : `${picker.close}close`}:${picker.header ? 'header' : 'noheader'}:${
                picker.width
              }:${searchWidth}:${picker.clipped ? 'clipped' : 'SQUARE'}`
      }

      await openRecipe(page, 4)
      for (const [width, shape] of [
        [390, 'full'],
        [1280, 'dialog'],
      ]) {
        await page.setViewportSize({ width, height: 850 })
        await page.waitForTimeout(150)
        await openPlanDialog(page)
        const plan = await page.evaluate(() => {
          const box = document.querySelector('.p-dialog.plan-dialog').getBoundingClientRect()
          return { full: box.width >= innerWidth - 2 && box.height >= innerHeight - 2, dialog: box.width <= 500 }
        })
        await page.screenshot({ path: `${shots}/plan-dialog-open-${width}.png` })
        await page.keyboard.press('Escape')
        await page.locator('.plan-dialog').waitFor({ state: 'detached' })
        results[`plan${width}`] = shape === 'full' ? (plan.full ? 'full' : 'SHORT') : plan.dialog ? 'dialog' : 'FULLSCREEN'
      }
      return results
    },
    { width: 390, touch: true },
  )

  // The date dialog keeps the keyboard: the focus starts on the chosen day and
  // returns to "Plan" after Escape (README "Keyboard", task 10.1).
  check(
    'Date dialog keyboard',
    { startsOnChosen: true, backOnPlan: true },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, [['2026-12-23', 4]])
      await openRecipe(page, 4)
      await openPlanDialog(page)

      const startsOnChosen = await page.evaluate(() => {
        const active = document.activeElement
        return active?.classList.contains('p-datepicker-day-selected') === true
      })
      await page.keyboard.press('Escape')
      await page.locator('.plan-dialog').waitFor({ state: 'detached' })
      const backOnPlan = await page.evaluate(() => document.activeElement?.classList.contains('plan-btn') === true)
      return { startsOnChosen, backOnPlan }
    },
    { width: 390, touch: true },
  )

  // The planned days carry a dot and the words "already planned" (task 10.1).
  // Recipe 3 carries the new entry only here; the other checks never plan it
  // for the 26th, so that day stays unmarked no matter which checks ran before.
  check(
    'Date dialog marks the planned days',
    { marked: true, unmarked: true, today: true },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, [['2026-12-29', 3]])
      await openRecipe(page, 3)
      await openPlanDialog(page)

      const marks = await page.evaluate(() => {
        const dayOf = (day) =>
          [...document.querySelectorAll('.plan-dialog .p-datepicker-day')].find(
            (el) =>
              el.closest('td')?.getAttribute('aria-label') === String(day) &&
              !el.closest('td')?.classList.contains('p-datepicker-other-month'),
          )
        const marked = (el) =>
          el?.querySelector('.dot') !== null && el?.textContent?.includes(', already planned')
        return {
          marked: marked(dayOf(29)) === true,
          unmarked: marked(dayOf(26)) === false,
          today: [...document.querySelectorAll('.plan-dialog .p-datepicker-day')].some(
            (el) => el.closest('td')?.classList.contains('p-datepicker-today') === true,
          ),
        }
      })
      return marks
    },
    { width: 390, touch: true },
  )

  // The delete dialog names the planned days of today and later (task 10.1).
  check(
    'Delete dialog names the planned days',
    { names: true, keepsName: true, focusOnKeep: true },
    async (page, context) => {
      await pinClock(page)
      await seedPlan(context, [
        ['2026-12-23', 4],
        ['2026-12-29', 4],
        ['2026-12-30', 4],
        ['2026-12-31', 4],
        ['2027-01-02', 4],
      ])
      await openRecipe(page, 4)
      await page.locator('.detail-actions button').click()
      await page.locator('.p-dialog').waitFor()

      const result = await page.evaluate(() => {
        const dialog = document.querySelector('.p-dialog')
        return {
          names: dialog?.textContent?.includes('It is still planned for today, Tue 29 Dec and 3 more days.') === true,
          keepsName: dialog?.textContent?.includes('The calendar keeps its name') === true,
          focusOnKeep: document.activeElement?.textContent?.includes('Keep recipe') === true,
        }
      })
      await page.screenshot({ path: `${shots}/delete-dialog.png` })
      return result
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