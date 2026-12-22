/** Display rules for tiles and effort, as pure functions (design D5). */

const EN_DASH = '–'

/** Maps effort 1, 2, 3 to Easy, Medium, Elaborate; null to an en dash. */
export function effortWord(effort: number | null): string {
  if (effort === null) return EN_DASH
  switch (effort) {
    case 1:
      return 'Easy'
    case 2:
      return 'Medium'
    case 3:
      return 'Elaborate'
    default:
      return EN_DASH
  }
}

/** Formats a tile value; null shows an en dash instead of hiding the tile. */
export function tileValue(value: number | null, format: (value: number) => string = String): string {
  if (value === null) return EN_DASH
  return format(value)
}