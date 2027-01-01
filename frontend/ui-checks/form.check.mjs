// Look of the app and the recipe form (#18 and #25; defects that only a real browser showed).
import { contrast, openDeleteConfirmation, route, sidewaysScroll } from './helpers.mjs'

export default function register(check, { shots }) {
  const newForm = async (page) => {
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
  }
  const selectedEffort = (page) => page.locator('.p-togglebutton-checked')

  check('no license banner on the overview', 0, async (page) => {
    await page.goto('/')
    await page.locator('.card').first().waitFor()
    return page.getByText(/invalid.*license/i).count()
  })
  check('"Not set" is selected for an empty effort', ['Not set'], async (page) => {
    await newForm(page)
    return selectedEffort(page).allInnerTexts()
  })
  check('selected effort is readable (4.5:1)', true, async (page) => {
    await newForm(page)
    await page.getByRole('button', { name: 'Medium' }).click()
    await page.waitForTimeout(400) // color transition
    return (await contrast(selectedEffort(page).locator('.p-togglebutton-label'))) >= 4.5
  })
  check('effort labels fit on one line on the phone', [true, 0], async (page) => {
    await newForm(page)
    const heights = await page.locator('.p-togglebutton').evaluateAll((all) => all.map((e) => e.offsetHeight))
    const clipped = await page.locator('.p-togglebutton').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).length)
    return [Math.max(...heights) < 60, clipped]
  }, { width: 390 })
  check('going from the new form to an edit form loads the recipe', ['', 'Käsespätzle'], async (page) => {
    await newForm(page)
    const before = await page.locator('#name').inputValue()
    await page.evaluate(() => (location.hash = '#/recipes/1/edit'))
    await page.waitForTimeout(600)
    return [before, await page.locator('#name').inputValue()]
  })
  check('create, edit and delete a recipe', ['Grießbrei', 'Milchreis', '/', 0], async (page) => {
    await newForm(page)
    await page.locator('#name').fill('Grießbrei')
    await page.getByRole('button', { name: 'Create recipe' }).click()
    await page.getByRole('heading', { name: 'Grießbrei' }).waitFor()
    const created = await page.getByRole('heading', { level: 1 }).innerText()
    await page.getByText('Edit', { exact: true }).click()
    await page.locator('#name').fill('Milchreis')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await page.getByRole('heading', { name: 'Milchreis' }).waitFor()
    const edited = await page.getByRole('heading', { level: 1 }).innerText()
    await openDeleteConfirmation(page)
    await page.getByRole('button', { name: 'Delete recipe' }).click()
    await page.locator('.card').first().waitFor()
    return [created, edited, route(page), await page.locator('.card .name', { hasText: 'Milchreis' }).count()]
  })
  for (const width of [390, 768, 1280]) {
    check(`no sideways scrolling at ${width} px`, [0, 0], async (page) => {
      await newForm(page)
      await page.screenshot({ path: `${shots}/form-${width}.png`, fullPage: true })
      const form = await sidewaysScroll(page)
      await page.goto('/#/recipes/1')
      await page.getByRole('button', { name: 'More actions' }).waitFor()
      await page.screenshot({ path: `${shots}/detail-${width}.png`, fullPage: true })
      return [form, await sidewaysScroll(page)]
    }, { width })
  }
}
