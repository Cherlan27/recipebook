import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { preset } from './theme'

/** The value of one CSS custom property in `style.css`, as a lowercase hex. */
const token = (name: string) => {
  // Read from disk: Vitest stubs CSS imports, so `?raw` would be empty.
  const css = readFileSync(path.join(process.cwd(), 'src', 'style.css'), 'utf8')
  const match = css.match(new RegExp(`^\\s*${name}:\\s*(#[0-9a-fA-F]{6})`, 'm'))
  if (!match) throw new Error(`${name} not found in style.css`)
  return match[1].toLowerCase()
}

/** The approved sage scale (docs/design/issue-32-sage-colors/sage.css). */
const steps = {
  50: '#f8faf7',
  100: '#e6ede2',
  200: '#cbd9c4',
  300: '#a9bfa0',
  400: '#839e79',
  500: '#64825b',
  600: '#4f6b4a',
  700: '#3d5439',
  800: '#33452f',
  900: '#2b3928',
  950: '#151f13',
}

describe('theme', () => {
  it('holds all sage steps 50 to 950', () => {
    const primary = preset.semantic?.primary as Record<string, string> | undefined
    for (const [step, value] of Object.entries(steps)) {
      expect(primary?.[step]).toBe(value)
    }
  })

  it('sets the sage primary in the light color scheme', () => {
    // Aura derives the component colors from the light color scheme; a value
    // only in semantic.primary never reaches the browser (design D2, ADR-14).
    expect(preset.semantic?.colorScheme?.light?.primary).toMatchObject({
      color: '#4f6b4a',
      contrastColor: '#ffffff',
      hoverColor: '#3d5439',
      activeColor: '#3d5439',
    })
  })

  it('agrees with the tokens in style.css', () => {
    const light = preset.semantic?.colorScheme?.light?.primary
    expect(token('--primary')).toBe(light?.color)
    expect(token('--primary-hover')).toBe(light?.hoverColor)
    expect(token('--primary-soft')).toBe(steps[100])
    expect(token('--primary-tint')).toBe(steps[50])
    expect(token('--primary-border')).toBe(steps[200])
    expect(token('--primary-border-hover')).toBe(steps[300])
  })
})
