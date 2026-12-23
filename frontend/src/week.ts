/**
 * Date logic of the week calendar (design D4, ADR-15).
 *
 * Pure functions on `YYYY-MM-DD` strings. Never `new Date('YYYY-MM-DD')`:
 * it parses as UTC and shifts the day for users east or west of it. All
 * arithmetic runs on `Date.UTC`, so New Year, leap days and daylight saving
 * changes cannot move a day. The tests set the system time explicitly.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** A day as `{ y, m, d }`; `m` is 1-12. */
interface Day {
  y: number
  m: number
  d: number
}

/** True when `value` is a string of the form `YYYY-MM-DD` that is a real day. */
export function isValidDay(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (match === null) return false
  const day = { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
  const check = new Date(Date.UTC(day.y, day.m - 1, day.d))
  return (
    check.getUTCFullYear() === day.y && check.getUTCMonth() === day.m - 1 && check.getUTCDate() === day.d
  )
}

function parseDay(value: string): Day {
  const [y, m, d] = value.split('-').map(Number)
  return { y: y!, m: m!, d: d! }
}

function toDayString(day: Day): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${day.y}-${pad(day.m)}-${pad(day.d)}`
}

/** A day shifted by `days` days (negative goes back). */
function shiftDays(day: Day, days: number): Day {
  const shifted = new Date(Date.UTC(day.y, day.m - 1, day.d + days))
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() + 1, d: shifted.getUTCDate() }
}

function weekday(day: Day): number {
  return new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay()
}

/** The local date of the device as `YYYY-MM-DD`. */
export function today(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** The Monday of the week the day is in (weeks run Monday to Sunday). */
export function mondayOf(value: string): string {
  const day = parseDay(value)
  // getUTCDay: Sunday is 0; shift it to 6 so Monday stays 0.
  const back = (weekday(day) + 6) % 7
  return toDayString(shiftDays(day, -back))
}

/** The seven days of the week that starts at `monday`, Monday first. */
export function daysOfWeek(monday: string): string[] {
  const day = parseDay(monday)
  return Array.from({ length: 7 }, (_, index) => toDayString(shiftDays(day, index)))
}

/** The Monday `weeks` weeks after the given Monday. */
export function shiftWeeks(monday: string, weeks: number): string {
  return toDayString(shiftDays(parseDay(monday), weeks * 7))
}

/**
 * The Monday of the `week` query value: any valid date means its week.
 * A missing, malformed or impossible value gives null, and the caller shows
 * the current week (calendar-ui spec).
 */
export function parseWeekQuery(value: unknown): string | null {
  if (!isValidDay(value)) return null
  return mondayOf(value)
}

/**
 * The heading of a week: "21 – 27 Dec 2026", "28 Dec – 3 Jan 2027" or,
 * across a year change, "29 Dec 2025 – 4 Jan 2026".
 */
export function rangeText(days: string[]): string {
  const first = parseDay(days[0]!)
  const last = parseDay(days[days.length - 1]!)
  if (first.y === last.y && first.m === last.m) {
    return `${first.d} – ${last.d} ${MONTHS[last.m - 1]} ${last.y}`
  }
  return `${first.d} ${MONTHS[first.m - 1]} – ${last.d} ${MONTHS[last.m - 1]} ${last.y}`
}

/**
 * A day as "Wed 23 Dec", "Today" when it is `today`, and with the year only
 * when it lies in another year than `today`.
 */
export function dayText(value: string, todayValue: string): string {
  if (value === todayValue) return 'Today'
  const day = parseDay(value)
  const todayYear = parseDay(todayValue).y
  const year = day.y === todayYear ? '' : ` ${day.y}`
  return `${WEEKDAYS[weekday(day)]} ${day.d} ${MONTHS[day.m - 1]}${year}`
}

/** The short weekday name: "Mon". */
export function weekdayShort(value: string): string {
  return WEEKDAYS[weekday(parseDay(value))]!
}

/** The long weekday name: "Monday", for the labels of buttons and dialogs. */
export function weekdayLong(value: string): string {
  return WEEKDAYS_LONG[weekday(parseDay(value))]!
}

/** Day and month without the weekday and the year: "21 Dec", "1 Jan". */
export function dayMonth(value: string): string {
  const day = parseDay(value)
  return `${day.d} ${MONTHS[day.m - 1]}`
}

/** Day and long month name: "24 December", for dialog labels. */
export function dayMonthLong(value: string): string {
  const day = parseDay(value)
  return `${day.d} ${MONTHS_LONG[day.m - 1]}`
}

/** The latest planned day up to and including `todayValue`, or null. */
export function lastPlannedOnOrBefore(dates: string[], todayValue: string): string | null {
  let last: string | null = null
  for (const day of dates) {
    if (day <= todayValue && (last === null || day > last)) last = day
  }
  return last
}

/** The first planned day after `todayValue`, or null. */
export function nextPlannedAfter(dates: string[], todayValue: string): string | null {
  for (const day of dates) {
    if (day > todayValue) return day
  }
  return null
}

/**
 * The first day from `todayValue` on that is not in `dates`: the day the date
 * dialog opens with, so nobody plans a recipe twice (design D9).
 */
export function firstFreeDayOnOrAfter(todayValue: string, dates: string[]): string {
  const planned = new Set(dates)
  let day = parseDay(todayValue)
  while (planned.has(toDayString(day))) day = shiftDays(day, 1)
  return toDayString(day)
}