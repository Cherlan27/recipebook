// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const script = fileURLToPath(new URL('./screenshot.mjs', import.meta.url))

describe('screenshot command', () => {
  it('exits with code 1 and names the folder that does not exist', () => {
    const run = spawnSync(process.execPath, [script, 'docs/design/missing'], { encoding: 'utf8' })

    expect(run.stderr.trim()).toBe('Folder docs/design/missing does not exist')
    expect(run.status).toBe(1)
  })
})
