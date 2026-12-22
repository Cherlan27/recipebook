// Planning for the mockup screenshot command: which pages, which files.
import { readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const WIDTHS = [390, 768, 1280]

/**
 * Plans the screenshots of one mockup folder. A relative folder is resolved
 * against baseDir; the images go to <repoRoot>/.ux-review/<folder-name>/.
 */
export function planScreenshots(folderArg, { baseDir, repoRoot }) {
  if (!folderArg) {
    throw new Error('No mockup folder given. Usage: npm run screenshot -- <folder>')
  }
  const folder = resolve(baseDir, folderArg)
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`Folder ${folderArg} does not exist`)
  }
  const outDir = join(repoRoot, '.ux-review', basename(folder))
  const names = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
    .map((entry) => entry.name)
    .sort()
  if (names.length === 0) {
    throw new Error(`Folder ${folderArg} holds no .html file`)
  }
  return names.map((name) => {
    const page = basename(name, '.html')
    return {
      htmlPath: join(folder, name),
      shots: WIDTHS.map((width) => ({ width, path: join(outDir, `${page}-${width}.png`) })),
    }
  })
}

/** File for tab number `tab` (counted from 1) of the page shot `shotPath`. */
export function tabShotPath(shotPath, tab) {
  return shotPath.replace(/\.png$/, `-tab-${tab}.png`)
}
