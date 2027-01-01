import { describe, expect, it } from 'vitest'
import { effortWord, sourceDomain, tileValue } from './display'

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

describe('sourceDomain', () => {
  it('shows the host without port and without a leading www. (scenario "Shown domain")', () => {
    expect(sourceDomain('HTTPS://WWW.Example.com:8443/Soup')).toBe('example.com')
    expect(sourceDomain('https://k\u00e4se.example.de')).toBe('k\u00e4se.example.de')
    expect(sourceDomain('http://192.168.1.5:8080/soup')).toBe('192.168.1.5')
    expect(sourceDomain('https://www.example.com/soup?id=7')).toBe('example.com')
  })

  it('shows nothing without a source', () => {
    expect(sourceDomain(null)).toBe('')
  })
})