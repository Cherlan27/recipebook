/** The route behind the hash, decoded. */
export const route = (page) => decodeURIComponent(page.url().split('#')[1])

/**
 * Reaches the delete confirmation the way the page does (issue #54): the
 * menu "⋯" opens, its entry "Delete recipe" is pressed, and the check waits
 * for the confirmation dialog.
 */
export const openDeleteConfirmation = async (page) => {
  await page.getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete recipe' }).click()
  await page.locator('.p-dialog').waitFor()
}

/** Pixels by which the page or the given scroll containers can scroll sideways. */
export const sidewaysScroll = (page, selector = 'main') =>
  page.evaluate(
    (selector) =>
      Math.max(
        document.documentElement.scrollWidth - innerWidth,
        ...[...document.querySelectorAll(selector)].map((e) => e.scrollWidth - e.clientWidth),
        0,
      ),
    selector,
  )

/** Contrast of a text against the background that is really painted behind it. */
export const contrast = (locator) =>
  locator.evaluate((element) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const rgba = (color) => {
      canvas.clearRect(0, 0, 1, 1)
      canvas.fillStyle = color
      canvas.fillRect(0, 0, 1, 1)
      return canvas.getImageData(0, 0, 1, 1).data
    }
    const luminance = ([r, g, b]) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * x + 0.7152 * y + 0.0722 * z
    }
    let painted = element
    while (painted.parentElement && rgba(getComputedStyle(painted).backgroundColor)[3] < 255) painted = painted.parentElement
    const [a, b] = [getComputedStyle(element).color, getComputedStyle(painted).backgroundColor].map((c) => luminance(rgba(c)))
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  })
