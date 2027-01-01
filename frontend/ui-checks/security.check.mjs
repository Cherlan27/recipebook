// Security headers and the content security policy in the browser (#28, design D7).
// The checks need the test accounts that `scripts/checkUi.mjs` seeds with `seed_accounts.py`.

const CSP_ERROR = /Content Security Policy/

export default function register(check) {
  /** Waits until `condition()` holds, without sleeping longer than a second. */
  const settles = async (condition) => {
    for (let i = 0; i < 40 && !condition(); i += 1) await new Promise((resolve) => setTimeout(resolve, 25))
    return condition()
  }

  check(
    'user interface under the policy',
    [0, 2, false, false],
    async (page) => {
      // Counts the CSP errors the page logs, so the checks can tell the ones
      // they cause from the ones the application causes itself.
      const cspErrors = []
      page.on('console', (message) => {
        if (message.type() === 'error' && CSP_ERROR.test(message.text())) cspErrors.push(message.text())
      })

      await page.goto('/')
      await page.locator('.app-header').waitFor()
      // The application itself must load without a single CSP error.
      const errorsDuringLoad = cspErrors.length

      // The remote script is served by this check when the browser asks for
      // it, so the check would fail without the policy: the script would run
      // and set the flag. With the policy the browser never asks.
      await page.route('https://example.org/csp-probe.js', (route) =>
        route.fulfill({
          contentType: 'application/javascript',
          body: 'window.__cspRemote = true',
        }),
      )

      // An inline script and a script from another origin must not run.
      await page.evaluate(() => {
        const inline = document.createElement('script')
        inline.textContent = 'window.__cspInline = true'
        document.head.appendChild(inline)
        const remote = document.createElement('script')
        remote.src = 'https://example.org/csp-probe.js'
        document.head.appendChild(remote)
      })
      await settles(() => cspErrors.length === 2)

      return [
        errorsDuringLoad,
        cspErrors.length,
        await page.evaluate(() => window.__cspInline !== undefined),
        await page.evaluate(() => window.__cspRemote !== undefined),
      ]
    },
    { consoleErrors: CSP_ERROR },
  )
}