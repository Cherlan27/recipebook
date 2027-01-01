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

/** The host of a source address without port and without a leading `www.`, in lower case (design D3). */
export function sourceDomain(sourceUrl: string | null): string {
  if (sourceUrl === null) return ''
  // Not `new URL().hostname`: it turns `k\u00e4se.de` into `xn--kse-qla.de` (design D3).
  const match = /^https?:\/\/([^/?#]+)/i.exec(sourceUrl)
  if (match === null) return ''
  const host = match[1]!.split(':')[0]!.toLowerCase()
  return host.startsWith('www.') ? host.slice(4) : host
}

/** Formats a tile value; null shows an en dash instead of hiding the tile. */
export function tileValue(value: number | null, format: (value: number) => string = String): string {
  if (value === null) return EN_DASH
  return format(value)
}