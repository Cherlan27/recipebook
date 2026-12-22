// Renders every HTML page of a mockup folder to .ux-review/<folder-name>/.
// Needs Chromium once: npx playwright install chromium
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, errors } from 'playwright'
import { planScreenshots, tabShotPath } from './screenshotPlan.mjs'

const VIEWPORT_HEIGHT = 900
const NETWORK_IDLE_TIMEOUT_MS = 10_000

async function capture(page, path) {
  await page.screenshot({ path, fullPage: true })
  console.log(path)
}

async function load(page, htmlPath) {
  await page.goto(pathToFileURL(htmlPath).href)
  try {
    await page.waitForLoadState('networkidle', { timeout: NETWORK_IDLE_TIMEOUT_MS })
  } catch (error) {
    // Slow or unreachable web fonts must not stop the run.
    if (!(error instanceof errors.TimeoutError)) throw error
  }
}

async function captureTabs(page, shotPath) {
  const tabs = await page.locator('[role="tab"]').all()
  for (const [index, tab] of tabs.entries()) {
    if (index === 0 || !(await tab.isVisible())) continue
    await tab.click()
    await tab.and(page.locator('[aria-selected="true"]')).waitFor()
    await capture(page, tabShotPath(shotPath, index + 1))
  }
}

async function render(plan) {
  const browser = await chromium.launch()
  try {
    for (const { htmlPath, shots } of plan) {
      for (const { width, path } of shots) {
        const page = await browser.newPage({ viewport: { width, height: VIEWPORT_HEIGHT } })
        await load(page, htmlPath)
        await capture(page, path)
        await captureTabs(page, path)
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
}

let plan
try {
  plan = planScreenshots(process.argv[2], {
    // npm runs scripts in frontend/; INIT_CWD is where the user called it.
    baseDir: process.env.INIT_CWD ?? process.cwd(),
    repoRoot: fileURLToPath(new URL('../../', import.meta.url)),
  })
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
await render(plan)
