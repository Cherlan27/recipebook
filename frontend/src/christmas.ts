/** When the Christmas greeting is due (christmas-greeting spec). */

import { today } from './week'

/** Holds the local date of "Don't show again today" (design D5 of #38). */
const MUTED_DAY = 'recipebook.greetingMutedDay'

/** True on December 24, 25 and 26, by the local date of the device. */
export function isChristmas(date: Date): boolean {
  return date.getMonth() === 11 && date.getDate() >= 24 && date.getDate() <= 26
}

// Storage can be blocked or full; then the app works as without the choice.
export function muteGreetingToday(): void {
  try {
    localStorage.setItem(MUTED_DAY, today())
  } catch {
    // Nothing to do: the greeting comes back at the next load.
  }
}

export function isGreetingMutedToday(): boolean {
  try {
    return localStorage.getItem(MUTED_DAY) === today()
  } catch {
    return false
  }
}
