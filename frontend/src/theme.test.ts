import { describe, expect, it } from 'vitest'
import { preset } from './theme'

describe('theme', () => {
  it('uses #c2410c as the primary color', () => {
    expect(preset.semantic?.primary?.color).toBe('#c2410c')
  })
})