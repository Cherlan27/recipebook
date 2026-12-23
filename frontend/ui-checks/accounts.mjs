/**
 * The test accounts of the browser checks (#5). One file feeds all sides: the
 * runner (`scripts/checkUi.mjs`), the checks and `seed_accounts.py`, which
 * creates them in the temporary database. No product code reads this.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const data = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'test-accounts.json'), 'utf8'),
)

/** The password of every test account. */
export const password = data.password

/** The name with exactly 50 characters, for header layout checks. */
export const longUsername = data.longUsername

/** Every account the checks log in with, including the 50-character name. */
export const users = [...data.users, longUsername]