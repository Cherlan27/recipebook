import { describe, expect, it } from 'vitest'
import { isChristmas } from './christmas'

// christmas-greeting spec; months are 0-based, dates are local.
describe.each([2026, 2027])('isChristmas in %i', (year) => {
  it.each([24, 25, 26])('is true on December %i, first and last minute', (day) => {
    expect(isChristmas(new Date(year, 11, day, 0, 0))).toBe(true)
    expect(isChristmas(new Date(year, 11, day, 23, 59))).toBe(true)
  })

  it.each([
    ['December 23', new Date(year, 11, 23, 23, 59)],
    ['December 27', new Date(year, 11, 27, 0, 0)],
    ['November 24', new Date(year, 10, 24, 12)],
    ['January 24', new Date(year, 0, 24, 12)],
  ])('is false on %s', (_, date) => {
    expect(isChristmas(date)).toBe(false)
  })
})
