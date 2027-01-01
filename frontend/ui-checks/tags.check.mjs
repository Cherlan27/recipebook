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

  /**
   * The response of the tag list request, registered before the navigation that
   * triggers it. Waiting for the body, not only for the response event: the event can
   * come while the body is still arriving, and Vue stores the list a moment later.
   * The body is complete before any later action reaches the browser, so typing after
   * this wait always sees the stored list.
   */
  const tagsAnswered = (page) => page.waitForResponse((r) => r.url().includes('/api/tags'))

  const newForm = async (page) => {
    const tags = tagsAnswered(page)
    await page.goto('/#/recipes/new')
    await page.locator('#name').waitFor()
    await (await tags).body()
  }

  /** Opens the overview; the list view loads the tag list like the form does. */
  const openOverview = async (page) => {
    const tags = tagsAnswered(page)
    await page.goto('/#/')
    await page.locator('.card').first().waitFor()
    await (await tags).body()
  }

  // The suggestion rows live in the overlay, the chips in the field itself; the overlay is
  // removed from the DOM after it closes, so these two never match the same element.
  const overlay = (page) => page.locator('.p-autocomplete-overlay')
  const suggestions = (page) => overlay(page).locator('[role="option"]')
  // Only real chips: the input row of the field is an option too (`p-autocomplete-input-chip`).
  const chips = (page) => page.locator('.tag-input [role="option"]:not(.p-autocomplete-input-chip)')

  /**
   * Waits until the overlay shows exactly the rows of the final query: one row per entry
   * of `texts`, in order, each starting with that visible text. The rows of a shorter
   * query that is still being typed do not match, so this never runs on half-typed rows.
   */
  const waitRows = (page, texts) =>
    page.waitForFunction(
      (expected) => {
        const rows = [...document.querySelectorAll('.p-autocomplete-overlay [role="option"]')]
        return (
          rows.length === expected.length &&
          rows.every((row, i) => row.textContent.trim().startsWith(expected[i]))
        )
      },
      texts,
    )

  /** Waits until the row whose visible text starts with `text` is the focused one. */
  const waitFocusedRow = (page, text) =>
    page.waitForFunction(
      (expected) =>
        [...document.querySelectorAll('.p-autocomplete-overlay [role="option"]')].some(
          (row) => row.textContent.trim().startsWith(expected) && row.getAttribute('data-p-focused') === 'true',
        ),
      text,
    )

  check(
    'Names of suggestions and chosen tags in the form',
    [['main', newTagRow('ma')], ['main', 'ma']],
    async (page) => {
      await newForm(page)
      const input = page.locator('#tags')
      await input.pressSequentially('ma')
      await waitRows(page, ['main', newTagRow('ma')])
      const suggested = await optionNames(page)
      await suggestions(page).first().click() // the "main" row
      await input.pressSequentially('ma')
      await waitRows(page, ['main', newTagRow('ma')]) // chosen tags stay in the list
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
      await openOverview(page)
      await page.getByRole('button', { name: /^Filters/ }).click()
      const input = page.locator('#tag-search')
      await input.waitFor()
      await input.pressSequentially('sp')
      await waitRows(page, ['spicy']) // the row for "sp" and no other
      const suggested = await optionNames(page)
      await suggestions(page).first().click()
      await overlay(page).waitFor({ state: 'detached' })
      await chips(page).first().waitFor()
      const chosen = await optionNames(page)
      return [suggested, chosen]
    },
  )

  // The two checks below guard the picking behavior. They read the visible chip text and
  // pick the rows by position, so they pass with and without the fix: only the aria-label
  // was broken, the visible text always was correct.
  const chipTexts = (page) => page.locator('.tag-input .chip').allInnerTexts()

  check('Tags picked and removed by pointer', ['ma'], async (page) => {
    await newForm(page)
    const input = page.locator('#tags')
    await input.pressSequentially('ma')
    await waitRows(page, ['main', newTagRow('ma')])
    await suggestions(page).first().click() // the "main" row
    await input.pressSequentially('ma')
    await waitRows(page, ['main', newTagRow('ma')]) // chosen tags stay in the list
    await suggestions(page).last().click() // the "Add new tag" row
    await overlay(page).waitFor({ state: 'detached' })
    await chips(page).nth(1).waitFor()
    await page.getByRole('button', { name: 'Remove tag main', exact: true }).click()
    await page.getByRole('button', { name: 'Remove tag main', exact: true }).waitFor({ state: 'detached' })
    return chipTexts(page)
  })

  check('Tags picked and removed by keyboard', ['main'], async (page) => {
    await newForm(page)
    const input = page.locator('#tags')
    await input.pressSequentially('ma')
    await waitRows(page, ['main', newTagRow('ma')])
    await page.keyboard.press('ArrowDown') // focuses the "main" row
    await waitFocusedRow(page, 'main')
    await page.keyboard.press('Enter') // picks it
    await overlay(page).waitFor({ state: 'detached' })
    await chips(page).first().waitFor()
    await input.pressSequentially('ma')
    await waitRows(page, ['main', newTagRow('ma')]) // chosen tags stay in the list
    await page.keyboard.press('ArrowDown') // the chosen "main" row
    await waitFocusedRow(page, 'main')
    await page.keyboard.press('ArrowDown') // the "Add new tag" row
    await waitFocusedRow(page, newTagRow('ma'))
    await page.keyboard.press('Enter') // adds "ma"
    await overlay(page).waitFor({ state: 'detached' })
    await chips(page).nth(1).waitFor()
    await page.keyboard.press('Backspace') // removes the last chip, "ma"
    await page.getByRole('button', { name: 'Remove tag ma', exact: true }).waitFor({ state: 'detached' })
    return chipTexts(page)
  })

  check(
    '"[object Object]" does not occur in the HTML of overview, panel, panel with suggestions, recipe, calendar and form',
    [true, true, true, true, true, true],
    async (page) => {
      const clean = async () => !(await page.content()).includes('[object Object]')
      await openOverview(page)
      const overview = await clean()
      await page.getByRole('button', { name: /^Filters/ }).click()
      const panelInput = page.locator('#tag-search')
      await panelInput.waitFor()
      await panelInput.pressSequentially('sp')
      await waitRows(page, ['spicy'])
      await suggestions(page).first().click()
      await overlay(page).waitFor({ state: 'detached' })
      await chips(page).first().waitFor()
      const panel = await clean()
      // The panel again with open suggestions next to the chosen chip: "spicy" is chosen
      // now, so "s" suggests only "sweet".
      await panelInput.pressSequentially('s')
      await waitRows(page, ['sweet'])
      const panelWithSuggestions = await clean()
      await page.goto('/#/recipes/1')
      await page.getByRole('button', { name: 'More actions' }).waitFor()
      const recipe = await clean()
      // The calendar comes before the form: leaving the form with changed tags asks first.
      await page.goto('/#/calendar')
      await page.locator('.day').first().waitFor()
      const calendar = await clean()
      await newForm(page)
      const input = page.locator('#tags')
      await input.pressSequentially('ma')
      await waitRows(page, ['main', newTagRow('ma')])
      await suggestions(page).first().click() // the "main" chip
      await chips(page).first().waitFor()
      await input.pressSequentially('ma')
      await waitRows(page, ['main', newTagRow('ma')]) // suggestions open next to a chosen chip
      const form = await clean()
      await suggestions(page).last().click() // adds "ma"
      await overlay(page).waitFor({ state: 'detached' })
      await chips(page).nth(1).waitFor()
      return [overview, panel, panelWithSuggestions, recipe, calendar, form]
    },
  )
}