/** When the Christmas greeting is due (christmas-greeting spec). */

/** True on December 24, 25 and 26, by the local date of the device. */
export function isChristmas(date: Date): boolean {
  return date.getMonth() === 11 && date.getDate() >= 24 && date.getDate() <= 26
}
