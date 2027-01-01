// Browser checks for the rendered app: `make check-ui` (see CONTRIBUTING.md).
//
// Runs every `ui-checks/*.check.mjs` file against the built frontend, served by the backend as in
// the container (ADR-7). Each file gets its own server on a free port with its own temporary,
// seeded database, so files run in parallel and never touch dev servers or real data.
// Usage: node scripts/checkUi.mjs [part of a file name]
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { password } from '../ui-checks/accounts.mjs'
import { recipes } from '../ui-checks/recipes.mjs'
import { startClock, TEST_START } from './startClock.mjs'

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const backend = path.resolve(frontend, '../backend')
const shots = path.join(frontend, '.ux-review', 'ui-checks')
const PARALLEL_PAGES = 4

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer().once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

/** Runs `seed_accounts.py` in the temporary database; its output fails the run. */
function seedAccounts(python, data) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, [path.join(frontend, 'ui-checks', 'seed_accounts.py')], {
      cwd: backend,
      env: { ...process.env, RECIPEBOOK_DATABASE_PATH: path.join(data, 'app.db') },
    })
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`account seeding failed (exit ${code}):\n${output}`)),
    )
  })
}

/** Logs in through the API and returns the session cookie as "name=value". */
async function sessionCookie(base, username) {
  const answer = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!answer.ok) throw new Error(`login of "${username}" failed: ${answer.status} ${await answer.text()}`)
  const cookie = answer.headers.getSetCookie()[0]?.split(';')[0]
  if (!cookie) throw new Error(`login of "${username}" returned no session cookie`)
  return cookie
}

async function startApp() {
  const data = mkdtempSync(path.join(tmpdir(), 'recipebook-ui-'))
  const port = await freePort()
  // The interpreter of the venv, not `uv run`: stopping it stops the server itself.
  const python = [path.join(backend, '.venv/Scripts/python.exe'), path.join(backend, '.venv/bin/python')].find(existsSync)
  if (!python) throw new Error('backend/.venv is missing, run `uv sync --directory backend`')
  const server = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--port', String(port)], {
    cwd: backend,
    // The photo folder lives next to the temporary database and is removed with it (design D8).
    env: {
      ...process.env,
      RECIPEBOOK_DATABASE_PATH: path.join(data, 'app.db'),
      RECIPEBOOK_UPLOAD_PATH: path.join(data, 'photos'),
    },
  })
  let log = ''
  server.stdout.on('data', (chunk) => (log += chunk))
  server.stderr.on('data', (chunk) => (log += chunk))
  const exited = new Promise((resolve) => server.once('exit', resolve))
  const stop = async () => {
    server.kill()
    await exited
    rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
  const base = `http://127.0.0.1:${port}`
  try {
    const deadline = Date.now() + 20_000
    while (!(await fetch(`${base}/health`).then((r) => r.ok, () => false))) {
      if (server.exitCode !== null || Date.now() > deadline) throw new Error(`the app did not start:\n${log}`)
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    await seedAccounts(python, data)
    // Every /api route except the login needs a session, so the seeding logs in.
    const cookie = await sessionCookie(base, 'Anna')
    for (const recipe of recipes) {
      const answer = await fetch(`${base}/api/recipes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify(recipe),
      })
      if (!answer.ok) throw new Error(`seeding failed: ${answer.status} ${await answer.text()}`)
    }
  } catch (error) {
    await stop()
    throw error
  }
  return { base, stop }
}

async function runFile(browser, file) {
  const checks = []
  /**
   * Registers a check: `run(page, context)` returns a value that must equal
   * `expected`. `user`: the account the check starts logged in as, `null` for
   * "not logged in". `consoleErrors`: a regular expression for the console
   * errors the check expects (the browser logs every 401, 429 and 5xx answer);
   * every other console error and every page error fails the check. `date`:
   * where the clock of the browser starts (see `startClock.mjs`).
   */
  const check = (name, expected, run, { width = 1280, touch = false, user = 'Anna', consoleErrors, date = TEST_START } = {}) =>
    checks.push({ name, expected, run, width, touch, user, consoleErrors, date })
  const { default: register } = await import(pathToFileURL(path.join(frontend, 'ui-checks', file)))
  register(check, { shots })

  const app = await startApp()
  let failed = 0
  const runOne = async ({ name, expected, run, width, touch, user, consoleErrors, date }) => {
    const context = await browser.newContext({ viewport: { width, height: 850 }, hasTouch: touch, isMobile: touch, baseURL: app.base })
    await context.addInitScript(startClock, date)
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    const errors = []
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(String(error)))
    page.on('console', (message) => {
      if (message.type() !== 'error') return
      if (consoleErrors !== undefined && consoleErrors.test(message.text())) return
      errors.push(message.text())
    })
    let got
    try {
      // Every check gets its own new session, so a logout cannot affect another one.
      if (user !== null) {
        const cookie = await sessionCookie(app.base, user)
        const at = cookie.indexOf('=')
        await context.addCookies([{ url: app.base, name: cookie.slice(0, at), value: cookie.slice(at + 1) }])
      }
      got = await run(page, context)
    } catch (error) {
      got = `ERROR ${String(error).split('\n')[0]}`
    }
    await context.close()
    const ok = JSON.stringify(got) === JSON.stringify(expected) && errors.length === 0 && pageErrors.length === 0
    if (!ok) failed += 1
    console.log(`${ok ? 'PASS' : 'FAIL'} ${file.replace('.check.mjs', '')}: ${name}`)
    if (!ok)
      console.log(
        `     expected ${JSON.stringify(expected)}\n     got      ${JSON.stringify(got)}` +
          [...errors, ...pageErrors].map((e) => `\n     console  ${e}`).join(''),
      )
  }
  const total = checks.length
  try {
    await Promise.all(
      Array.from({ length: PARALLEL_PAGES }, async () => {
        while (checks.length > 0) await runOne(checks.shift())
      }),
    )
  } finally {
    await app.stop()
  }
  return { total, failed }
}

if (!existsSync(path.join(frontend, 'dist/index.html'))) {
  console.error('frontend/dist is missing, run `npm run build` first (or `make check-ui`).')
  process.exit(1)
}
const files = readdirSync(path.join(frontend, 'ui-checks')).filter((name) => name.endsWith('.check.mjs') && name.includes(process.argv[2] ?? ''))
if (files.length === 0) {
  console.error('No matching file in frontend/ui-checks/.')
  process.exit(1)
}
mkdirSync(shots, { recursive: true })
const browser = await chromium.launch()
const results = await Promise.allSettled(files.map((file) => runFile(browser, file)))
await browser.close()
let total = 0
let failed = 0
for (const result of results) {
  if (result.status === 'rejected') {
    failed += 1
    console.error(result.reason)
  } else {
    total += result.value.total
    failed += result.value.failed
  }
}
console.log(failed > 0 ? `${failed} FAILED (${total} checks)` : `ALL PASSED (${total} checks)`)
process.exit(failed > 0 ? 1 : 0)
