/**
 * Date logic of the calendar (design D4, ADR-15): pure functions on
 * `YYYY-MM-DD` strings, no `new Date('YYYY-MM-DD')`.
 *
 * The tests run in Europe/Berlin (east of UTC) and set the system time
 * explicitly, so the midnight and daylight-saving cases are deterministic.
 */
process.env.TZ = 'Europe/Berlin'

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  daysOfWeek,
  dayMonth,
  dayMonthLong,
  dayText,
  firstFreeDayOnOrAfter,
  isValidDay,
  lastPlannedOnOrBefore,
  mondayOf,
  nextPlannedAfter,
  parseWeekQuery,
  rangeText,
  shiftWeeks,
  today,
  weekdayLong,
  weekdayShort,
} from './week'

afterEach(() => {
  vi.useRealTimers()
})

describe('today', () => {
  it('is the local date, shortly after midnight', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-23T00:30:00+01:00'))
    expect(today()).toBe('2026-12-23')
  })

  it('is the previous local date, shortly before midnight', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T23:30:00+01:00'))
    expect(today()).toBe('2026-12-22')
  })

  it('differs from the UTC date east of UTC', () => {
    // 23:30 UTC on the 22nd is already the 23rd in Berlin.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T23:30:00Z'))
    expect(today()).toBe('2026-12-23')
  })

  it('is the first of the year at New Year', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-01T00:15:00+01:00'))
    expect(today()).toBe('2027-01-01')
  })
})

describe('mondayOf', () => {
  it('keeps the Monday itself', () => {
    expect(mondayOf('2026-12-21')).toBe('2026-12-21')
  })

  it('maps Wednesday to its Monday', () => {
    expect(mondayOf('2026-12-23')).toBe('2026-12-21')
  })

  it('maps Sunday to the Monday of the same week', () => {
    expect(mondayOf('2026-12-27')).toBe('2026-12-21')
  })

  it('maps a Monday in January to the Monday in December of the year before', () => {
    // 1 January 2027 is a Friday; its week starts on 28 December 2026.
    expect(mondayOf('2027-01-01')).toBe('2026-12-28')
  })

  it('works across the spring daylight saving change', () => {
    // Sunday 29 March 2026 is the change in Europe/Berlin.
    expect(mondayOf('2026-03-29')).toBe('2026-03-23')
    expect(mondayOf('2026-04-01')).toBe('2026-03-30')
  })

  it('works across the autumn daylight saving change', () => {
    // Sunday 25 October 2026 is the change in Europe/Berlin.
    expect(mondayOf('2026-10-25')).toBe('2026-10-19')
    expect(mondayOf('2026-10-26')).toBe('2026-10-26')
  })

  it('works on a leap day', () => {
    expect(mondayOf('2024-02-29')).toBe('2024-02-26')
  })
})

describe('daysOfWeek', () => {
  it('answers the seven days from Monday to Sunday', () => {
    expect(daysOfWeek('2026-12-21')).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ])
  })

  it('crosses New Year', () => {
    expect(daysOfWeek('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
  })
})

describe('shiftWeeks', () => {
  it('shifts forward across New Year', () => {
    expect(shiftWeeks('2026-12-21', 1)).toBe('2026-12-28')
    expect(shiftWeeks('2026-12-28', 1)).toBe('2027-01-04')
  })

  it('shifts backward across New Year', () => {
    expect(shiftWeeks('2027-01-04', -1)).toBe('2026-12-28')
  })

  it('shifts across the daylight saving changes without a day lost', () => {
    expect(shiftWeeks('2026-03-23', 1)).toBe('2026-03-30')
    expect(shiftWeeks('2026-10-19', 1)).toBe('2026-10-26')
  })

  it('shifts by many weeks', () => {
    expect(shiftWeeks('2026-12-21', 0)).toBe('2026-12-21')
    expect(shiftWeeks('2026-12-21', -52)).toBe('2025-12-22')
  })
})

describe('isValidDay', () => {
  it('accepts real days', () => {
    expect(isValidDay('2026-12-23')).toBe(true)
    expect(isValidDay('2024-02-29')).toBe(true)
  })

  it('rejects impossible days, wrong shapes and other values', () => {
    expect(isValidDay('2026-02-30')).toBe(false)
    expect(isValidDay('2026-02-29')).toBe(false) // 2026 is no leap year
    expect(isValidDay('2026-13-01')).toBe(false)
    expect(isValidDay('abc')).toBe(false)
    expect(isValidDay('2026-12-3')).toBe(false)
    expect(isValidDay('2026-12-23T00:00:00')).toBe(false)
    expect(isValidDay(undefined)).toBe(false)
    expect(isValidDay(5)).toBe(false)
  })
})

describe('parseWeekQuery', () => {
  it('answers the Monday of the week of any valid date', () => {
    expect(parseWeekQuery('2026-12-23')).toBe('2026-12-21')
    expect(parseWeekQuery('2026-12-21')).toBe('2026-12-21')
    expect(parseWeekQuery('2027-01-02')).toBe('2026-12-28')
  })

  it('answers null for a missing, malformed or impossible week', () => {
    expect(parseWeekQuery(undefined)).toBeNull()
    expect(parseWeekQuery('abc')).toBeNull()
    expect(parseWeekQuery('2026-02-30')).toBeNull()
    expect(parseWeekQuery(['2026-12-21'])).toBeNull()
  })
})

describe('rangeText', () => {
  it('names one month with its year', () => {
    expect(rangeText(['2026-12-21', '2026-12-27'])).toBe('21 – 27 Dec 2026')
  })

  it('names two months, the year goes behind the last day', () => {
    expect(rangeText(['2026-12-28', '2027-01-03'])).toBe('28 Dec – 3 Jan 2027')
    expect(rangeText(['2025-12-29', '2026-01-04'])).toBe('29 Dec – 4 Jan 2026')
  })
})

describe('dayText', () => {
  it('names weekday, day and month', () => {
    expect(dayText('2026-12-24', '2026-12-23')).toBe('Thu 24 Dec')
    expect(dayText('2026-12-26', '2026-12-23')).toBe('Sat 26 Dec')
  })

  it('says Today for the given day', () => {
    expect(dayText('2026-12-23', '2026-12-23')).toBe('Today')
  })

  it('adds the year only when it differs from the year of today', () => {
    expect(dayText('2027-01-03', '2026-12-23')).toBe('Sun 3 Jan 2027')
    expect(dayText('2025-12-03', '2026-12-23')).toBe('Wed 3 Dec 2025')
  })
})

describe('day name helpers', () => {
  it('names the weekday short and long', () => {
    expect(weekdayShort('2026-12-21')).toBe('Mon')
    expect(weekdayLong('2026-12-24')).toBe('Thursday')
    expect(weekdayLong('2027-01-03')).toBe('Sunday')
  })

  it('names day and month without the year', () => {
    expect(dayMonth('2026-12-21')).toBe('21 Dec')
    expect(dayMonth('2027-01-01')).toBe('1 Jan')
  })

  it('names day and long month for dialog labels', () => {
    expect(dayMonthLong('2026-12-24')).toBe('24 December')
  })
})

describe('planned dates', () => {
  const dates = ['2026-12-03', '2026-12-23', '2026-12-29']

  it('last planned is the latest day up to today', () => {
    expect(lastPlannedOnOrBefore(dates, '2026-12-23')).toBe('2026-12-23')
    expect(lastPlannedOnOrBefore(dates, '2026-12-28')).toBe('2026-12-23')
  })

  it('last planned hides days after today', () => {
    expect(lastPlannedOnOrBefore(['2026-12-29'], '2026-12-23')).toBeNull()
  })

  it('next planned is the first day after today', () => {
    expect(nextPlannedAfter(dates, '2026-12-23')).toBe('2026-12-29')
    expect(nextPlannedAfter(dates, '2026-12-03')).toBe('2026-12-23')
  })

  it('next planned is null without a later day', () => {
    expect(nextPlannedAfter(['2026-12-03'], '2026-12-23')).toBeNull()
    expect(nextPlannedAfter([], '2026-12-23')).toBeNull()
  })

  it('the first free day is the first day from today on without the recipe', () => {
    expect(firstFreeDayOnOrAfter('2026-12-23', dates)).toBe('2026-12-24')
    expect(firstFreeDayOnOrAfter('2026-12-24', dates)).toBe('2026-12-24')
    expect(firstFreeDayOnOrAfter('2026-12-29', ['2026-12-28', '2026-12-29', '2026-12-30'])).toBe(
      '2026-12-31',
    )
  })
})