// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { planScreenshots, tabShotPath } from './screenshotPlan.mjs'

let repoRoot

beforeEach(() => {
  repoRoot = mkdtempSync(join(tmpdir(), 'screenshot-plan-'))
})

afterEach(() => {
  rmSync(repoRoot, { recursive: true, force: true })
})

function createFolder(name, files) {
  const folder = join(repoRoot, name)
  mkdirSync(folder, { recursive: true })
  for (const file of files) writeFileSync(join(folder, file), '')
  return folder
}

describe('planScreenshots', () => {
  it('plans three widths for each HTML page directly in the folder', () => {
    createFolder('mockups-x', ['overview.html', 'detail.html', 'mockup.css'])
    createFolder(join('mockups-x', 'sub'), ['inner.html'])

    const plan = planScreenshots('mockups-x', { baseDir: repoRoot, repoRoot })

    const outDir = join(repoRoot, '.ux-review', 'mockups-x')
    expect(plan.flatMap((page) => page.shots.map((shot) => shot.path))).toEqual(
      [
        'detail-390.png',
        'detail-768.png',
        'detail-1280.png',
        'overview-390.png',
        'overview-768.png',
        'overview-1280.png',
      ].map((name) => join(outDir, name)),
    )
    expect(plan.map((page) => page.htmlPath)).toEqual(
      ['detail.html', 'overview.html'].map((name) => join(repoRoot, 'mockups-x', name)),
    )
  })
})

describe('tabShotPath', () => {
  it('appends the tab number to the page shot name', () => {
    expect(tabShotPath(join('out', 'detail-390.png'), 2)).toBe(join('out', 'detail-390-tab-2.png'))
  })
})

describe('planScreenshots with invalid input', () => {
  const plan = (folderArg) => () => planScreenshots(folderArg, { baseDir: repoRoot, repoRoot })

  it('names the missing argument', () => {
    expect(plan(undefined)).toThrow('No mockup folder given')
  })

  it('names the folder that does not exist', () => {
    expect(plan('docs/design/missing')).toThrow('Folder docs/design/missing does not exist')
  })

  it('names the folder without HTML files', () => {
    createFolder('empty', ['mockup.css'])

    expect(plan('empty')).toThrow('Folder empty holds no .html file')
  })
})
