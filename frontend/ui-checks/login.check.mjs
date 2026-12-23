// Login, session expiry and the login dialog (#5). The checks need the test
// accounts that `scripts/checkUi.mjs` seeds with `seed_accounts.py`.
import { longUsername, password } from './accounts.mjs'
import { route, sidewaysScroll } from './helpers.mjs'

const UNAUTHORIZED = /401/

export default function register(check, { shots }) {
  /** Fills a login form and submits it with Enter. */
  const fill = async (page, username, pw = password) => {
    await page.locator('#login-username').fill(username)
    await page.locator('#login-password').fill(pw)
    await page.keyboard.press('Enter')
  }
  const logOut = (page) => page.getByRole('button', { name: 'Log out' }).click()

  /** Waits until the logout deleted the session cookie of this context. */
  const noSessionCookie = async (page, context) => {
    for (let i = 0; i < 100; i += 1) {
      if ((await context.cookies()).length === 0) return
      await page.waitForTimeout(50)
    }
    throw new Error('the session cookie survived the logout')
  }

  /**
   * True once the dialog and its mask have no running or pending animation
   * left and the dialog has no enter/leave transition class: the opening
   * scale-up ended and the dialog has its final size. The mask keeps its
   * "enter-active" class for good (PrimeVue), so only its animations count.
   */
  const dialogSettled = (page) =>
    page.waitForFunction(() => {
      const dialog = document.querySelector('.login-dialog')
      const mask = document.querySelector('.p-dialog-mask')
      if (dialog === null) return false
      const inTransition = /(?:^|\s)\S*(?:enter|leave)\S*(?:\s|$)/.test(dialog.getAttribute('class') ?? '')
      const unfinished = [dialog, ...(mask === null ? [] : [mask])].some((element) =>
        element.getAnimations({ subtree: true }).some((animation) => animation.playState !== 'finished'),
      )
      return !inTransition && !unfinished
    })

  /**
   * Opens the new recipe form with a name, drops the session, and asks to save:
   * the save answers 401 and the login dialog appears above the form. The checks
   * measure and shoot the dialog, so they wait until its opening animation ended.
   */
  const openDialog = async (page, context, name) => {
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await page.getByLabel(/^Name/).fill(name)
    await context.clearCookies()
    await page.getByRole('button', { name: 'Create recipe' }).click()
    await page.locator('#dialog-login-password').waitFor()
    await dialogSettled(page)
  }

  check('login page, then the wanted page', ['/login', 0, true, '/?q=soup'], async (page) => {
    await page.goto('/#/?q=soup')
    await page.locator('.login-card').waitFor()
    const landedOn = route(page).split('?')[0]
    const headerCount = await page.locator('.app-header').count()
    const focusOnUsername = await page.evaluate(() => document.activeElement.id === 'login-username')
    await fill(page, 'anna')
    await page.locator('.app-header').waitFor()
    return [landedOn, headerCount, focusOnUsername, route(page)]
  }, { user: null, consoleErrors: UNAUTHORIZED })
  check('next=/login does not trap the user', '/', async (page) => {
    await page.goto('/#/login?next=/login')
    await fill(page, 'Anna')
    await page.locator('.app-header').waitFor()
    return route(page)
  }, { user: null })
  check('foreign next opens the overview', '/', async (page) => {
    await page.goto('/#/login?next=//example.com')
    await fill(page, 'Anna')
    await page.locator('.app-header').waitFor()
    return route(page)
  }, { user: null })
  check('wrong password', ['Anna', '', true], async (page) => {
    await page.goto('/#/login')
    await fill(page, 'Anna', 'wrong-password-1')
    await page.getByText('The username or password is wrong.').waitFor()
    return [
      await page.locator('#login-username').inputValue(),
      await page.locator('#login-password').inputValue(),
      await page.getByRole('button', { name: 'Log in', exact: true }).isEnabled(),
    ]
  }, { user: null, consoleErrors: UNAUTHORIZED })
  check('waiting after 5 failures', [true, true], async (page, context) => {
    for (let i = 0; i < 5; i += 1) {
      await context.request.post('/api/auth/login', { data: { username: 'nobody-wait', password: 'x' } })
    }
    await page.goto('/#/login')
    await fill(page, 'nobody-wait')
    await page.getByText('Too many failed attempts').waitFor()
    await page.screenshot({ path: `${shots}/throttled-1280.png` })
    return [
      await page.getByRole('button', { name: 'Log in', exact: true }).isDisabled(),
      /Try again in \d+ seconds/.test(await page.locator('.alert').innerText()),
    ]
  }, { user: null, consoleErrors: /429/ })
  check('logout', ['/login', 0, 401], async (page, context) => {
    await page.goto('/')
    await page.locator('.app-header').waitFor()
    await logOut(page)
    await page.locator('.login-card').waitFor()
    // The login card appears before the logout answer deletes the cookie.
    await noSessionCookie(page, context)
    return [route(page), await page.locator('.app-header').count(), (await context.request.get('/api/auth/me')).status()]
  })
  for (const [kind, fail] of [
    ['no answer', (intercepted) => intercepted.abort()],
    ['500', (intercepted) => intercepted.fulfill({ status: 500, body: '' })],
    ['502', (intercepted) => intercepted.fulfill({ status: 502, body: '' })],
  ]) {
    check(`logout fails: ${kind}`, ['/recipes/new', 1, true], async (page) => {
      await page.goto('/#/recipes/new')
      await page.locator('.app-header').waitFor()
      await page.route('**/api/auth/logout', fail)
      await logOut(page)
      // The toast comes only after the app went back to the form.
      await page.getByText('Logout failed.').waitFor()
      await page.locator('.app-header').waitFor()
      return [
        route(page),
        await page.locator('.app-header').count(),
        (await page.locator('.app-header').innerText()).includes('Anna'),
      ]
    }, { consoleErrors: /net::ERR_FAILED|status of 5\d\d/ })
  }
  check('logout with unsaved input, keep editing', ['/recipes/new', 'Draft', 200], async (page, context) => {
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await page.getByLabel(/^Name/).fill('Draft')
    await logOut(page)
    await page.getByRole('button', { name: 'Keep editing' }).click()
    await page.getByText('Discard your changes?').waitFor({ state: 'hidden' })
    return [route(page), await page.getByLabel(/^Name/).inputValue(), (await context.request.get('/api/auth/me')).status()]
  })
  check('header appears after the backend is back', 1, async (page) => {
    await page.route('**/api/**', (intercepted) => intercepted.abort())
    await page.goto('/#/')
    await page.waitForTimeout(700) // the app must try the backend while it is down
    await page.unroute('**/api/**')
    await page.evaluate(() => (location.hash = '#/recipes/new'))
    await page.locator('.app-header').waitFor()
    return page.locator('.app-header').count()
  }, { consoleErrors: /net::ERR_FAILED/ })
  check('session expired on a page', [true, true], async (page, context) => {
    await page.goto('/')
    await page.locator('.app-header').waitFor()
    // The seeded recipes hold nr 1-7 and the form uses max+1; 101 stays free.
    const created = await context.request.post('/api/recipes', { data: { nr: 101, name: 'Expired page' } })
    const id = (await created.json()).id
    await context.clearCookies()
    await page.evaluate((recipeId) => (location.hash = `#/recipes/${recipeId}`), id)
    await page.getByText('Please log in again').waitFor()
    await page.screenshot({ path: `${shots}/expired-1280.png` })
    await fill(page, 'Anna')
    await page.getByRole('heading', { name: 'Expired page' }).waitFor()
    return [true, route(page) === `/recipes/${id}`]
  }, { consoleErrors: UNAUTHORIZED })
  check(
    'dialog: focus, username, Escape, focus back',
    ['dialog-login-password', 'Anna', 0, 'Create recipe', 'Escape test'],
    async (page, context) => {
      await openDialog(page, context, 'Escape test')
      await page.waitForFunction(() => document.activeElement?.id === 'dialog-login-password')
      const focused = await page.evaluate(() => document.activeElement.id)
      const username = await page.locator('#dialog-login-username').inputValue()
      await page.keyboard.press('Escape')
      // The focus returns while the dialog still fades out; the count needs the end.
      await page.locator('.login-dialog').waitFor({ state: 'hidden' })
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('Create recipe'))
      return [
        focused,
        username,
        await page.locator('.login-dialog').count(),
        await page.evaluate(() => document.activeElement.innerText?.trim().slice(0, 30)),
        await page.getByLabel(/^Name/).inputValue(),
      ]
    },
    { consoleErrors: UNAUTHORIZED },
  )
  check('dialog: "Not now" returns the focus', 'Create recipe', async (page, context) => {
    await openDialog(page, context, 'Not now test')
    await page.getByRole('button', { name: 'Not now' }).click()
    await page.waitForFunction(() => document.activeElement?.textContent?.includes('Create recipe'))
    return page.evaluate(() => document.activeElement.innerText?.trim().slice(0, 30))
  }, { consoleErrors: UNAUTHORIZED })
  check('dialog: log in and save once', [true, 1], async (page, context) => {
    const name = `Dialog save ${Date.now()}`
    await openDialog(page, context, name)
    await page.locator('#dialog-login-password').fill(password)
    await page.getByRole('button', { name: 'Log in and save' }).click()
    await page.getByRole('heading', { name }).waitFor()
    const list = await (await context.request.get('/api/recipes')).json()
    return [/^\/recipes\/\d+$/.test(route(page)), list.items.filter((item) => item.name === name).length]
  }, { consoleErrors: UNAUTHORIZED })
  check(
    'dialog: save fails after the login, focus stays on the error',
    ['alert', 0],
    async (page, context) => {
      await openDialog(page, context, 'Save fails')
      await page.route('**/api/recipes', (intercepted) =>
        intercepted.request().method() === 'POST'
          ? intercepted.fulfill({
              status: 422,
              contentType: 'application/json',
              body: JSON.stringify({ detail: [{ loc: ['body', 'name'], msg: 'Bad name' }] }),
            })
          : intercepted.continue(),
      )
      await page.locator('#dialog-login-password').fill(password)
      await page.getByRole('button', { name: 'Log in and save' }).click()
      await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'alert')
      await page.locator('.login-dialog').waitFor({ state: 'hidden' })
      return [
        await page.evaluate(
          () => document.activeElement.getAttribute('role') ?? document.activeElement.outerHTML.slice(0, 80),
        ),
        await page.locator('.login-dialog').count(),
      ]
    },
    { consoleErrors: /401|422/ },
  )
  for (const width of [390, 768, 1280]) {
    check(`no sideways scrolling and touch targets, login ${width}`, [0, true], async (page) => {
      await page.goto('/#/login?expired=1')
      await page.locator('.login-card').waitFor()
      await page.screenshot({ path: `${shots}/login-${width}.png` })
      return [
        await sidewaysScroll(page),
        await page.evaluate(() =>
          [...document.querySelectorAll('.login-card button, .login-card input')].every(
            (element) => element.getBoundingClientRect().height >= 43.5,
          ),
        ),
      ]
    }, { width, user: null })
    check(`long username keeps "Log out" inside ${width}`, [0, true, true], async (page) => {
      await page.goto('/')
      await page.locator('.app-header').waitFor()
      await page.screenshot({ path: `${shots}/header-${width}.png` })
      const box = await page.getByRole('button', { name: 'Log out' }).boundingBox()
      return [await sidewaysScroll(page), box.x + box.width <= width, box.height >= 43.5]
    }, { width, user: longUsername })
    check(`dialog fits ${width}`, [0, true], async (page, context) => {
      await openDialog(page, context, `Fit ${width}`)
      await page.screenshot({ path: `${shots}/dialog-${width}.png` })
      const box = await page.locator('.login-dialog').boundingBox()
      return [await sidewaysScroll(page), box.x >= 0 && box.x + box.width <= width]
    }, { width, consoleErrors: UNAUTHORIZED })
  }
}