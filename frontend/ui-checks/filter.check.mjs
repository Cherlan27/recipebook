// Search and filters of the overview (#10; findings R1-R13 of its review).
import { route, sidewaysScroll } from './helpers.mjs'

const THUMBS = ['Time, from', 'Time, to', 'Effort, from', 'Effort, to', "Kids' favorite, from", "Kids' favorite, to"]
const SETTLE = 600 // longer than the 300 ms delay of search and keys

export default function register(check, { shots }) {
  const listRequests = (page) => {
    const urls = []
    page.on('request', (r) => /\/api\/recipes(\?|$)/.test(r.url()) && urls.push(r.url()))
    return urls
  }
  const overview = async (page, query = '') => {
    await page.goto(`/#/${query}`)
    await page.locator('.card, .message').first().waitFor()
  }
  const panel = async (page, query) => {
    await overview(page, query)
    await page.getByRole('button', { name: /^Filters/ }).click()
    await page.waitForTimeout(SETTLE)
  }
  const isOpen = async (page) => (await page.locator('.filter-drawer').count()) === 1
  const thumb = (page, index) => page.locator('.p-slider-handle').nth(index)
  const search = (page) => page.getByRole('searchbox')
  const names = (page) => page.locator('.card .name').allInnerTexts()

  /** Drags a thumb to a stop; answers the route, the requests before release and the panel state. */
  const drag = async (page, index, stop, { stops = 7, pause = 0 } = {}) => {
    const requests = listRequests(page)
    await thumb(page, index).scrollIntoViewIfNeeded()
    const box = await thumb(page, index).boundingBox()
    const bar = await thumb(page, index).locator('xpath=..').boundingBox()
    const [from, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const to = bar.x + (bar.width * stop) / stops
    await page.mouse.move(from, y)
    await page.mouse.down()
    await page.mouse.move(to + (to > from ? 6 : -6), y, { steps: 15 })
    await page.waitForTimeout(pause)
    const early = requests.length
    await page.mouse.up()
    await page.waitForTimeout(SETTLE)
    return [route(page), early, await isOpen(page)]
  }
  const touchDrag = async (page, index, stop) => {
    await thumb(page, index).scrollIntoViewIfNeeded()
    const box = await thumb(page, index).boundingBox()
    const bar = await thumb(page, index).locator('xpath=..').boundingBox()
    const [from, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const target = bar.x + (bar.width * stop) / 7
    const to = target + (target > from ? 6 : -6)
    const cdp = await page.context().newCDPSession(page)
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await send('touchStart', [{ x: from, y }])
    for (let i = 1; i <= 12; i += 1) await send('touchMove', [{ x: from + ((to - from) * i) / 12, y }])
    await send('touchEnd', [])
    await page.waitForTimeout(SETTLE)
    return route(page)
  }
  const clickBar = async (page, slider, stop, stops) => {
    const box = await page.locator('.p-slider').nth(slider).boundingBox()
    await page.mouse.click(box.x + (box.width * stop) / stops, box.y + box.height / 2)
    await page.waitForTimeout(SETTLE)
    return [route(page), await page.locator('.slider-value').nth(slider).innerText()]
  }

  for (const [text, expected] of [['suppe linsen', ['Linsen Suppe']], ['KÄSE', ['Käsespätzle']], ['masse', ['Maße Brot']], ['%', []]]) {
    check(`search "${text}"`, expected, async (page) => {
      await overview(page)
      await search(page).pressSequentially(text)
      await page.waitForTimeout(SETTLE)
      return names(page)
    })
  }
  check('typing goes on after a pause', ['suppe linsen', ['Linsen Suppe']], async (page) => {
    await overview(page)
    await search(page).click()
    await page.keyboard.type('suppe ')
    await page.waitForTimeout(SETTLE)
    await page.keyboard.type('linsen')
    await page.waitForTimeout(SETTLE)
    return [await search(page).inputValue(), await names(page)]
  })
  check('opening a card right after typing keeps its address', '/recipes/2', async (page) => {
    await overview(page)
    // One step in the page: on a slow machine more than the 300 ms delay can pass
    // between two Playwright calls, and the list is filtered before the click (#46).
    await search(page).evaluate((input) => {
      input.value = 'su'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      document.querySelectorAll('.card')[1].click()
    })
    await page.waitForURL(/#\/recipes\//)
    await page.waitForTimeout(SETTLE)
    return route(page)
  })
  check('back from a recipe keeps the filter, leaving requests no list', ['/?tags=main', 0], async (page) => {
    await overview(page, '?tags=main')
    const requests = listRequests(page)
    await page.locator('.card').first().click()
    await page.getByRole('button', { name: 'More actions' }).waitFor()
    const onLeave = requests.length
    await page.goBack()
    await page.locator('.card').first().waitFor()
    return [route(page), onLeave]
  })
  check('"Clear search and filters" on no match', ['/', 7], async (page) => {
    await overview(page, '?q=zzz')
    await page.getByRole('button', { name: 'Clear search and filters' }).click()
    await page.locator('.card').first().waitFor()
    return [route(page), await page.locator('.card').count()]
  })

  check('panel stays open after a quick pick', ['/?tags=main', true, 'true'], async (page) => {
    await panel(page)
    const pick = page.locator('.filter-drawer .opt').first()
    await pick.click()
    await page.waitForTimeout(SETTLE)
    return [route(page), await isOpen(page), await pick.getAttribute('aria-pressed')]
  })
  check('rare tag from "Other tags"', ['/?tags=spicy', true], async (page) => {
    await panel(page)
    await page.locator('#tag-search').pressSequentially('sp')
    await page.getByRole('option').filter({ hasText: 'spicy' }).click()
    await page.waitForTimeout(SETTLE)
    return [route(page), await isOpen(page)]
  })
  check('"Clear all" in the panel resets the sliders', ['/', ['Any time', 'Any effort', 'Any rating']], async (page) => {
    await panel(page, '?time=15-60&tags=main')
    await page.locator('.filter-drawer').getByRole('button', { name: 'Clear all' }).click()
    await page.waitForTimeout(SETTLE)
    return [route(page), await page.locator('.slider-value').allInnerTexts()]
  })

  check('drag: "from" stops at "to"', ['/?time=60-60', 0, true], async (page) => {
    await panel(page, '?time=15-60')
    return drag(page, 0, 6)
  })
  check('drag: "to" stops at "from"', ['/?time=15-15', 0, true], async (page) => {
    await panel(page, '?time=15-60')
    return drag(page, 1, 0)
  })
  check('drag: equal thumbs split upwards', ['/?time=60-120', 0, true], async (page) => {
    await panel(page, '?time=60-60')
    return drag(page, 1, 6)
  })
  check('drag: equal thumbs split downwards', ['/?time=15-60', 0, true], async (page) => {
    await panel(page, '?time=60-60')
    return drag(page, 1, 1)
  })
  check('drag: a pause does not request the list', ['/?time=15-120', 0, true], async (page) => {
    await panel(page, '?time=15-60')
    return drag(page, 1, 6, { pause: 700 })
  })
  check('drag: another slider keeps a range between the stops', ['/?time=20-50&effort=1-2', 0, true], async (page) => {
    await panel(page, '?time=20-50')
    return drag(page, 3, 1, { stops: 2 })
  })
  check('touch drag: "from" stops at "to"', '/?time=60-60', async (page) => {
    await panel(page, '?time=15-60')
    return touchDrag(page, 0, 6)
  }, { width: 390, touch: true })
  check('touch drag: equal thumbs split downwards', '/?time=15-60', async (page) => {
    await panel(page, '?time=60-60')
    return touchDrag(page, 1, 1)
  }, { width: 390, touch: true })

  check('key: Escape applies a pending change', ['/?time=30-60', false], async (page) => {
    await panel(page, '?time=15-60')
    await thumb(page, 0).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(SETTLE)
    return [route(page), await isOpen(page)]
  })
  check('key: the thumb keeps the focus', 'Time, from', async (page) => {
    await panel(page, '?time=15-60')
    await thumb(page, 0).focus()
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(SETTLE)
    return page.evaluate(() => document.activeElement.getAttribute('aria-label'))
  })

  for (const [name, query, slider, stop, stops, expected] of [
    ['right of both thumbs', '?time=15-60', 0, 5.2, 7, ['/?time=15-90', '15–90 min']],
    ['left of both thumbs', '?time=15-60', 0, 0.1, 7, ['/?time=0-60', 'Up to 60 min']],
    ['nearer to the lower thumb', '?time=30-90', 0, 2.8, 7, ['/?time=45-90', '45–90 min']],
    ['nearer to the upper thumb', '', 2, 8.2, 10, ['/?kids=0-8', 'Up to 8']],
  ]) {
    check(`bar click ${name}`, expected, async (page) => {
      await panel(page, query)
      return clickBar(page, slider, stop, stops)
    })
  }
  check('bar click after a drag of the other thumb', ['/?time=15-90', '15–90 min'], async (page) => {
    await panel(page, '?time=30-60')
    await drag(page, 0, 1)
    return clickBar(page, 0, 5, 7)
  })

  check('each thumb has its own name', [1, 1, 1, 1, 1, 1], async (page) => {
    await panel(page)
    return Promise.all(THUMBS.map((name) => page.getByRole('slider', { name, exact: true }).count()))
  })
  check('thumbs are centred on the track', [true, true], async (page) => {
    await panel(page, '?time=15-60')
    return page.locator('.p-slider').first().evaluate((slider) => {
      const track = slider.getBoundingClientRect()
      return [...slider.querySelectorAll('.p-slider-handle')].map((handle, i) => {
        const box = handle.getBoundingClientRect()
        const x = track.left + (track.width * [1, 4][i]) / 7
        return Math.abs(box.top + box.height / 2 - track.top - track.height / 2) <= 1 && Math.abs(box.left + box.width / 2 - x) <= 1
      })
    })
  })
  check('phone panel shows its content', [true, true], async (page) => {
    await panel(page)
    const content = await page.locator('.filter-drawer .p-drawer-content').boundingBox()
    const drawer = await page.locator('.filter-drawer').boundingBox()
    return [content.height > 400, drawer.height <= 850 * 0.88 + 1]
  }, { width: 390 })
  for (const width of [390, 768, 1280]) {
    check(`no sideways scrolling at ${width} px`, [0, 0], async (page) => {
      await overview(page, '?tags=main&time=15-60&effort=1-2')
      await page.screenshot({ path: `${shots}/overview-${width}.png` })
      const list = await sidewaysScroll(page)
      await panel(page, '?tags=main&time=15-60&effort=1-2')
      await page.screenshot({ path: `${shots}/filters-${width}.png` })
      return [list, await sidewaysScroll(page, '.filter-drawer .p-drawer-content')]
    }, { width })
  }
}
