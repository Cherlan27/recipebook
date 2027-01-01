// Tests must not depend on the day they run: on December 24 to 26 the Christmas
// greeting would cover the app (design D4 of #38).

/** The start date of unit tests and browser checks: 23 December 2026, 12:00 local time. */
export const TEST_START = [2026, 11, 23, 12]

/**
 * Replaces `Date` with one whose clock starts at `start` (year, month index, day,
 * hour in local time) and keeps ticking. Explicit dates are unchanged.
 * Self-contained: Playwright sends its source to the browser.
 */
export function startClock(start) {
  const RealDate = Date
  const offset = new RealDate(...start).getTime() - RealDate.now()
  const now = () => RealDate.now() + offset
  globalThis.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) => Reflect.construct(target, args.length === 0 ? [now()] : args, newTarget),
    apply: () => new RealDate(now()).toString(),
    get: (target, property, receiver) => (property === 'now' ? now : Reflect.get(target, property, receiver)),
  })
}
