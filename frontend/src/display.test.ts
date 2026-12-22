import { describe, expect, it } from 'vitest'
import { effortWord, tileValue } from './display'

describe('effortWord', () => {
  it('shows 1, 2 and 3 as Easy, Medium and Elaborate', () => {
    expect(effortWord(1)).toBe('Easy')
    expect(effortWord(2)).toBe('Medium')
    expect(effortWord(3)).toBe('Elaborate')
  })

  it('shows a dash for a missing effort', () => {
    expect(effortWord(null)).toBe('–')
  })
})

describe('tileValue', () => {
  it('shows a dash for a missing value', () => {
    expect(tileValue(null, (n) => `${n} min`)).toBe('–')
  })

  it('shows the formatted value', () => {
    expect(tileValue(45, (n) => `${n} min`)).toBe('45 min')
    expect(tileValue(7, (n) => `${n}/10`)).toBe('7/10')
    expect(tileValue(0, (n) => `${n}/10`)).toBe('0/10')
    expect(tileValue(4)).toBe('4')
  })
})