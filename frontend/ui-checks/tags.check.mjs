// Accessible names of tag suggestions and chosen chips (#35; screen readers announced
// "[object Object]" because the fields passed `field` instead of `optionLabel`).

/** The visible text of the "Add new tag" row for `query`. */
const newTagRow = (query) => `Add new tag “${query}”`

export default function register(check) {
  /**
   * The accessible names of all option elements, read from the accessibility tree,
   * never from the inner text. The field's own input row is also an option, but it
   * wraps the combobox and is not a suggestion or a chip.
   */
  const optionNames = async (page) => {
    const lines = (await page.locator('body').ariaSnapshot()).split('\n')
    const names = []
    for (let i = 0; i < lines.length; i += 1) {
      const match = /^\s*- option "(.*)"(.*)$/.exec(lines[i])
      if (!match) continue
      const next = lines[i + 1] ?? ''
      if (/^\s+-\s*combobox/.test(next) && next.length > lines[i].length) continue // the input row
      names.push(match[1])
    }
    return names
  }

  const newForm = async (page) => {
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
  }

  // The suggestion rows live in the overlay, the chips in the field itself; the overlay is
  // removed from the DOM after it closes, so these two never match the same element.
  const overlay = (page) => page.locator('.p-autocomplete-overlay')
  const suggestions = (page) => overlay(page).locator('[role="option"]')
  const chips = (page) => page.locator('.tag-input [role="option"]')

  check(
    'Names of suggestions and chosen tags in the form',
    [['main', newTagRow('ma')], ['main', 'ma']],
    async (page) => {
      await newForm(page)
      const input = page.locator('#tags')
      await input.pressSequentially('ma')
      await suggestions(page).first().waitFor()
      const suggested = await optionNames(page)
      await suggestions(page).first().click() // the "main" row
      await input.pressSequentially('ma')
      await suggestions(page).last().waitFor()
      await suggestions(page).last().click() // the "Add new tag" row
      await overlay(page).waitFor({ state: 'detached' })
      await chips(page).nth(1).waitFor()
      const chosen = await optionNames(page)
      return [suggested, chosen]
    },
  )

  check(
    'Names of suggestions and chosen tags in the panel',
    [['spicy'], ['spicy']],
    async (page) => {
      await page.goto('/#/')
      await page.locator('.card').first().waitFor()
      await page.getByRole('button', { name: /^Filters/ }).click()
      const input = page.locator('#tag-search')
      await input.waitFor()
      await input.pressSequentially('sp')
      await suggestions(page).first().waitFor()
      const suggested = await optionNames(page)
      await suggestions(page).first().click()
      await overlay(page).waitFor({ state: 'detached' })
      await chips(page).first().waitFor()
      const chosen = await optionNames(page)
      return [suggested, chosen]
    },
  )
}