/**
 * Pure filter logic for the overview (design D6, D8, ADR-12).
 *
 * The address is the source of truth: `parseQuery` reads it into `Filters`,
 * `toQuery` writes them back, `toApiParams` maps them to the list request.
 * Range texts and chip labels live here so tests can check the words without
 * a browser. Invalid address values are dropped, never thrown.
 */

/** A range with stored values (minutes, effort 1-3, kids' rating 0-10); `hi: null` is open. */
export interface FieldRange {
  lo: number
  hi: number | null
}

export interface Filters {
  q: string
  tags: string[]
  time: FieldRange | null
  effort: FieldRange | null
  kids: FieldRange | null
  /** Only recipes to cook ahead; the address knows only `true` (design D2, #50). */
  mealPrep: boolean
}

/** The shape of a Vue Router query (design D6). */
export type QueryInput = Record<string, unknown>

const EN_DASH = '\u2013'

/** Field bounds: lowest and highest allowed value, `null` highest means unbounded. */
const BOUNDS: Record<'time' | 'effort' | 'kids', [number, number | null]> = {
  time: [0, null],
  effort: [1, 3],
  kids: [0, 10],
}

const FULL: Record<'effort' | 'kids', FieldRange> = {
  effort: { lo: 1, hi: 3 },
  kids: { lo: 0, hi: 10 },
}

const EFFORT_WORDS: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Elaborate' }

function isFull(field: 'time' | 'effort' | 'kids', range: FieldRange | null): boolean {
  if (range === null) return true
  if (field === 'time') return range.lo === 0 && range.hi === null
  return range.lo === FULL[field].lo && range.hi === FULL[field].hi
}

function firstString(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
  return ''
}

function stringList(value: unknown): string[] {
  if (typeof value === 'string') return value === '' ? [] : [value]
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === 'string')
  return []
}

/** Parses one `lower-upper` range; a bad or out-of-bounds range gives null (design D2). */
function parseRange(field: 'time' | 'effort' | 'kids', value: unknown): FieldRange | null {
  if (typeof value !== 'string') return null
  const match = /^(\d+)-(\d*)$/.exec(value)
  if (match === null) return null
  const lo = Number(match[1])
  const hi = match[2] === '' ? null : Number(match[2])
  const [low, high] = BOUNDS[field]
  for (const bound of [lo, hi]) {
    if (bound === null) continue
    if (bound < low || (high !== null && bound > high)) return null
  }
  if (hi !== null && lo > hi) return null
  return { lo, hi }
}

function dropFull(range: FieldRange | null, field: 'time' | 'effort' | 'kids'): FieldRange | null {
  return range !== null && isFull(field, range) ? null : range
}

function rangeParam(range: FieldRange | null): string | undefined {
  if (range === null) return undefined
  return `${range.lo}-${range.hi ?? ''}`
}

/** Reads the filters from an address query; invalid values are dropped (design D6). */
export function parseQuery(query: QueryInput): Filters {
  return {
    q: firstString(query.q),
    tags: stringList(query.tags),
    // A full time range from a hand-crafted address counts as no filter (R4).
    time: dropFull(parseRange('time', query.time), 'time'),
    effort: parseRange('effort', query.effort),
    kids: parseRange('kids', query.kids),
    // Only `true` filters; any other value in the address is dropped (design D2).
    mealPrep: query.meal_prep === 'true',
  }
}

/** Writes the filters into an address query; empty filters give an empty record. */
export function toQuery(filters: Filters): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {}
  if (filters.q !== '') query.q = filters.q
  if (filters.tags.length > 0) query.tags = filters.tags
  const time = rangeParam(filters.time)
  if (time !== undefined) query.time = time
  const effort = rangeParam(filters.effort)
  if (effort !== undefined) query.effort = effort
  const kids = rangeParam(filters.kids)
  if (kids !== undefined) query.kids = kids
  if (filters.mealPrep) query.meal_prep = 'true'
  return query
}

/** Maps the filters to the parameters of the list request (design D6). */
export function toApiParams(filters: Filters): Record<string, unknown> {
  const params: Record<string, unknown> = {}
  if (filters.q !== '') params.q = filters.q
  if (filters.tags.length > 0) params.tags = filters.tags
  const time = rangeParam(filters.time)
  if (time !== undefined) params.time = time
  const effort = rangeParam(filters.effort)
  if (effort !== undefined) params.effort = effort
  const kids = rangeParam(filters.kids)
  if (kids !== undefined) params.kids = kids
  if (filters.mealPrep) params.meal_prep = true
  return params
}

/** The number of active filters on the "Filters" button; the search text does not count. */
export function activeCount(filters: Filters): number {
  return (
    filters.tags.length +
    (filters.time === null ? 0 : 1) +
    (filters.effort === null ? 0 : 1) +
    (filters.kids === null ? 0 : 1) +
    (filters.mealPrep ? 1 : 0)
  )
}

/** Sorts a thumb pair, which keeps the thumbs from passing and splits equal thumbs by direction (D8). */
export function normalizeRange(lo: number, hi: number): [number, number] {
  return lo <= hi ? [lo, hi] : [hi, lo]
}

/**
 * Which bound a slider gesture moves and which handle started it. The choice
 * holds until the gesture ends, so further steps keep moving the same bound (D8, R6).
 */
export interface ThumbGesture {
  bound: 'lo' | 'hi' | null
  handle: number | null
}

/**
 * Applies one slider update (a key step or a pointer drag move) to a thumb pair.
 *
 * `next` is what the slider component proposes: it moved the value of the thumb
 * it last touched, possibly past the other thumb or the field bounds. The moved
 * bound stops at the other bound and never moves it. From equal thumbs the
 * direction chooses the bound, no matter which handle moved. A gesture that
 * moves the other handle of a pair that is not equal starts a new choice.
 */
export function moveThumb(
  old: [number, number],
  next: [number, number],
  gesture: ThumbGesture,
  min: number,
  max: number,
  mode: 'drag' | 'step' = 'step',
): { stops: [number, number]; gesture: ThumbGesture } {
  const loDiff = next[0] - old[0]
  const hiDiff = next[1] - old[1]
  const loMoved = loDiff !== 0
  const hiMoved = hiDiff !== 0
  if (!loMoved && !hiMoved) return { stops: old, gesture } // the component clamped; nothing moved
  const handle = loMoved ? 0 : 1
  const delta = loMoved ? loDiff : hiDiff
  let bound = gesture.bound
  if (mode === 'drag') {
    // Within one pointer drag the chosen bound stays (R6); only a drag that
    // starts with equal thumbs picks it by direction.
    if (bound === null) {
      bound =
        old[0] === old[1] ? (delta < 0 ? 'lo' : 'hi') : loMoved ? 'lo' : 'hi'
    }
  } else if (old[0] === old[1]) {
    bound = delta < 0 ? 'lo' : 'hi' // equal thumbs: the direction decides, not the handle
  } else if (bound === null || gesture.handle !== handle) {
    bound = loMoved ? 'lo' : 'hi'
  }
  // A key step moves the bound by its delta; a drag follows the dragged position.
  // Both stop at the other bound and at the field bounds, and never move it.
  const target = mode === 'step' ? (bound === 'lo' ? old[0] + delta : old[1] + delta) : next[handle]
  const stops: [number, number] =
    bound === 'lo'
      ? [Math.min(Math.max(target, min), old[1]), old[1]]
      : [old[0], Math.max(Math.min(target, max), old[0])]
  return { stops, gesture: { bound, handle } }
}

/**
 * The bar-click move (R13): a click on the slider bar moves the nearest
 * thumb to the nearest stop. `value` is the click position in stop units,
 * possibly between the stops. At equal distance the lower thumb moves;
 * from equal thumbs the side of the click chooses the bound. The returned
 * stop is always a whole index within the bounds.
 */
export function barClickMove(
  stops: [number, number],
  value: number,
  min: number,
  max: number,
): { bound: 'lo' | 'hi'; stop: number } {
  const stop = Math.min(Math.max(Math.round(value), min), max)
  let bound: 'lo' | 'hi'
  if (stops[0] === stops[1]) {
    bound = value < stops[0] ? 'lo' : 'hi' // equal thumbs: the side of the click decides
  } else {
    bound = Math.abs(stops[0] - value) <= Math.abs(stops[1] - value) ? 'lo' : 'hi'
  }
  return { bound, stop }
}

/** The range text above the time slider. */
export function timeText(range: FieldRange | null): string {
  if (isFull('time', range)) return 'Any time'
  const { lo, hi } = range as FieldRange
  if (lo === hi) return `${lo} min`
  if (hi === null) return `From ${lo} min`
  if (lo === 0) return `Up to ${hi} min`
  return `${lo}${EN_DASH}${hi} min`
}

/** An open upper bound (`hi: null`) means the top stop of the field (R4). */
function withTopStop(range: FieldRange, top: number): { lo: number; hi: number } {
  return range.hi === null ? { lo: range.lo, hi: top } : { lo: range.lo, hi: range.hi }
}

/** The range text above the effort slider. */
export function effortText(range: FieldRange | null): string {
  if (range === null) return 'Any effort'
  const { lo, hi } = withTopStop(range, 3)
  if (lo === 1 && hi === 3) return 'Any effort'
  if (lo === hi) return `${EFFORT_WORDS[lo]} only`
  return `${EFFORT_WORDS[lo]} ${EN_DASH} ${EFFORT_WORDS[hi]}`
}

/** The range text above the kids' favorite slider. */
export function kidsText(range: FieldRange | null): string {
  if (range === null) return 'Any rating'
  const { lo, hi } = withTopStop(range, 10)
  if (lo === 0 && hi === 10) return 'Any rating'
  if (lo === hi) return `${lo} only`
  if (hi === 10) return `${lo} or more`
  if (lo === 0) return `Up to ${hi}`
  return `${lo}${EN_DASH}${hi}`
}

/** The label of a removable chip in the overview chip row. */
export function chipLabel(field: 'time' | 'effort' | 'kids', range: FieldRange): string {
  if (field === 'time') return timeText(range)
  if (field === 'effort') return effortText(range)
  const { lo, hi } = withTopStop(range, 10)
  return `Kids ${lo}${EN_DASH}${hi}`
}