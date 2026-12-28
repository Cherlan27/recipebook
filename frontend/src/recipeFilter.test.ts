import { describe, expect, it } from 'vitest'
import {
  activeCount,
  barClickMove,
  chipLabel,
  effortText,
  kidsText,
  moveThumb,
  normalizeRange,
  parseQuery,
  timeText,
  toApiParams,
  toQuery,
  type Filters,
  type ThumbGesture,
} from './recipeFilter'

const empty: Filters = { q: '', tags: [], time: null, effort: null, kids: null, mealPrep: false }

describe('range texts', () => {
  it('reads a closed time range as "15–60 min"', () => {
    expect(timeText({ lo: 15, hi: 60 })).toBe('15\u201360 min')
  })

  it('reads an open-ended time range from the bottom as "Up to 60 min"', () => {
    expect(timeText({ lo: 0, hi: 60 })).toBe('Up to 60 min')
  })

  it('reads a time range without an upper bound as "From 90 min"', () => {
    expect(timeText({ lo: 90, hi: null })).toBe('From 90 min')
  })

  it('reads the full time range as "Any time"', () => {
    expect(timeText(null)).toBe('Any time')
    expect(timeText({ lo: 0, hi: null })).toBe('Any time')
  })

  it('reads an effort range as "Easy \u2013 Medium" and "Medium only"', () => {
    expect(effortText({ lo: 1, hi: 2 })).toBe('Easy \u2013 Medium')
    expect(effortText({ lo: 2, hi: 2 })).toBe('Medium only')
  })

  it('reads the full effort range as "Any effort"', () => {
    expect(effortText(null)).toBe('Any effort')
    expect(effortText({ lo: 1, hi: 3 })).toBe('Any effort')
  })

  it('reads a kids range reaching the top as "5 or more"', () => {
    expect(kidsText({ lo: 5, hi: 10 })).toBe('5 or more')
  })

  // R4: a hand-crafted address with an open upper bound means the top stop.
  it('reads an open upper bound for effort as reaching Elaborate', () => {
    expect(effortText({ lo: 1, hi: null })).toBe('Any effort') // the full range
    expect(effortText({ lo: 2, hi: null })).toBe('Medium \u2013 Elaborate')
  })

  it('reads an open upper bound for kids as reaching 10', () => {
    expect(kidsText({ lo: 5, hi: null })).toBe('5 or more')
    expect(kidsText({ lo: 0, hi: null })).toBe('Any rating')
  })

  it('reads the full kids range as "Any rating"', () => {
    expect(kidsText(null)).toBe('Any rating')
    expect(kidsText({ lo: 0, hi: 10 })).toBe('Any rating')
  })
})

describe('chip labels', () => {
  it('labels the time and effort chips with their range text', () => {
    expect(chipLabel('time', { lo: 15, hi: 60 })).toBe('15\u201360 min')
    expect(chipLabel('effort', { lo: 1, hi: 2 })).toBe('Easy \u2013 Medium')
  })

  it('labels a kids\' chip "Kids 5\u201310"', () => {
    expect(chipLabel('kids', { lo: 5, hi: 10 })).toBe('Kids 5\u201310')
  })

  // R4: an open upper bound in the chip label reads as the top stop.
  it('labels a chip with an open upper bound with the top stop', () => {
    expect(chipLabel('kids', { lo: 5, hi: null })).toBe('Kids 5\u201310')
    expect(chipLabel('effort', { lo: 2, hi: null })).toBe('Medium \u2013 Elaborate')
  })
})

describe('parseQuery', () => {
  it('reads search, repeated tags and ranges from the address', () => {
    expect(
      parseQuery({ q: 'soup', tags: ['main', 'pasta'], time: '15-60', effort: '1-2', kids: '5-10' }),
    ).toEqual({
      q: 'soup',
      tags: ['main', 'pasta'],
      time: { lo: 15, hi: 60 },
      effort: { lo: 1, hi: 2 },
      kids: { lo: 5, hi: 10 },
      mealPrep: false,
    })
  })

  it('reads a single tag string and an open upper bound', () => {
    expect(parseQuery({ tags: 'main', time: '90-' })).toEqual({
      ...empty,
      tags: ['main'],
      time: { lo: 90, hi: null },
    })
  })

  it('gives the empty filters for an empty address', () => {
    expect(parseQuery({})).toEqual(empty)
  })

  it('reads a full time range from the address as no filter (R4)', () => {
    expect(parseQuery({ time: '0-' })).toEqual(empty)
  })

  it('reads the meal prep flag from the address (scenario "Address restores the switch")', () => {
    expect(parseQuery({ tags: 'main', meal_prep: 'true', time: '15-60' })).toEqual({
      ...empty,
      tags: ['main'],
      time: { lo: 15, hi: 60 },
      mealPrep: true,
    })
  })

  it('ignores other meal prep values in the address (scenario "Invalid meal prep value in the address")', () => {
    // Only `true` filters; other values are dropped, never thrown (design D2).
    expect(parseQuery({ meal_prep: 'yes' })).toEqual(empty)
    expect(parseQuery({ meal_prep: 'false' })).toEqual(empty)
    expect(parseQuery({ meal_prep: ['true', 'true'] })).toEqual(empty)
  })

  it('drops invalid address values', () => {
    // "60-15" is reversed, "x" and "five-10" are not numbers, "0-9" and "11-12" are
    // outside the field's range, "-5-10" is not lower-upper, "6" has no upper part.
    expect(
      parseQuery({ q: 'soup', time: '60-15', effort: 'x', kids: 'five-10' }),
    ).toEqual({ ...empty, q: 'soup' })
    expect(parseQuery({ effort: '0-9' })).toEqual(empty)
    expect(parseQuery({ kids: '11-12' })).toEqual(empty)
    expect(parseQuery({ time: '-5-10' })).toEqual(empty)
    expect(parseQuery({ time: '6' })).toEqual(empty)
  })
})

describe('toQuery', () => {
  it('writes search, tags and ranges into the address, an open upper bound as "90-"', () => {
    expect(
      toQuery({ ...empty, q: 'soup', tags: ['main', 'pasta'], time: { lo: 90, hi: null }, effort: { lo: 1, hi: 2 } }),
    ).toEqual({ q: 'soup', tags: ['main', 'pasta'], time: '90-', effort: '1-2' })
  })

  it('writes nothing for the empty filters', () => {
    expect(toQuery(empty)).toEqual({})
  })

  it('writes the meal prep flag as "meal_prep=true" only when it is on', () => {
    expect(toQuery({ ...empty, mealPrep: true })).toEqual({ meal_prep: 'true' })
    expect(toQuery(empty)).toEqual({})
  })
})

describe('toApiParams', () => {
  it('maps the filters to the list parameters', () => {
    expect(
      toApiParams({ ...empty, q: 'soup', tags: ['main'], time: { lo: 90, hi: null }, effort: { lo: 1, hi: 2 } }),
    ).toEqual({ q: 'soup', tags: ['main'], time: '90-', effort: '1-2' })
  })

  it('maps the empty filters to no parameters', () => {
    expect(toApiParams(empty)).toEqual({})
  })

  it('maps the meal prep flag to the meal_prep parameter only when it is on', () => {
    expect(toApiParams({ ...empty, mealPrep: true })).toEqual({ meal_prep: true })
    expect(toApiParams(empty)).toEqual({})
  })
})

describe('activeCount', () => {
  it('counts 0 without filters and does not count the search text', () => {
    expect(activeCount(empty)).toBe(0)
    expect(activeCount({ ...empty, q: 'soup' })).toBe(0)
  })

  it('counts each tag and each range once', () => {
    expect(activeCount({ ...empty, tags: ['main', 'pasta'], time: { lo: 15, hi: 60 } })).toBe(3)
  })

  it('counts the meal prep switch once when it is on', () => {
    expect(activeCount({ ...empty, mealPrep: true })).toBe(1)
    expect(activeCount({ ...empty, tags: ['main'], mealPrep: true })).toBe(2)
  })
})

describe('moveThumb', () => {
  const noGesture: ThumbGesture = { bound: null, handle: null }

  it('keeps the thumb from moving past the other one (R6)', () => {
    // "From" thumb on 1, three steps right: it stops at 4, the other thumb stays.
    let gesture = noGesture
    let stops: [number, number] = [1, 4]
    for (const next of [[2, 4], [3, 4], [4, 4]] as [number, number][]) {
      const result = moveThumb(stops, next, gesture, 0, 7)
      stops = result.stops
      gesture = result.gesture
    }
    expect(stops).toEqual([4, 4])
    // One more step up from equal thumbs moves the upper bound; the from thumb stays at 4.
    const result = moveThumb(stops, [5, 4], gesture, 0, 7)
    expect(result.stops).toEqual([4, 5])
  })

  it('moves the lower bound for three steps down from equal thumbs (R6)', () => {
    // Both thumbs on 4; the "to" thumb (handle 1) goes down three times.
    let gesture = noGesture
    let stops: [number, number] = [4, 4]
    for (const next of [[4, 3], [3, 3], [2, 3]] as [number, number][]) {
      const result = moveThumb(stops, next, gesture, 0, 7)
      stops = result.stops
      gesture = result.gesture
    }
    expect(stops).toEqual([1, 4])
  })

  it('moves the upper bound for three steps up from equal thumbs (R6)', () => {
    // Both thumbs on 4; the "from" thumb (handle 0) goes up three times.
    let gesture = noGesture
    let stops: [number, number] = [4, 4]
    for (const next of [[5, 4], [5, 5], [5, 6]] as [number, number][]) {
      const result = moveThumb(stops, next, gesture, 0, 7)
      stops = result.stops
      gesture = result.gesture
    }
    expect(stops).toEqual([4, 7])
  })

  it('re-decides the bound when the other thumb is grabbed (R6)', () => {
    // The gesture chose the upper bound on handle 0; now handle 1 moves down.
    const gesture: ThumbGesture = { bound: 'hi', handle: 0 }
    expect(moveThumb([4, 6], [4, 5], gesture, 0, 7).stops).toEqual([4, 5])
  })

  it('keeps the old stops when the component clamped the move (R6)', () => {
    expect(moveThumb([4, 4], [4, 4], noGesture, 0, 7).stops).toEqual([4, 4])
  })

  it('clamps the moved bound at the field bounds (R6)', () => {
    // The lower bound is on 0 and the gesture pushes it down: it stays.
    const gesture: ThumbGesture = { bound: 'lo', handle: 1 }
    expect(moveThumb([0, 4], [0, 3], gesture, 0, 7).stops).toEqual([0, 4])
    const top: ThumbGesture = { bound: 'hi', handle: 0 }
    expect(moveThumb([4, 7], [5, 7], top, 0, 7).stops).toEqual([4, 7])
  })

  it('keeps the chosen bound within one drag past the other thumb (R6)', () => {
    // One drag of the "from" thumb from [1,4] far past the other thumb: the
    // lower bound stays chosen and stops at 4; only the upper bound never moves.
    let gesture = noGesture
    let stops: [number, number] = [1, 4]
    for (const next of [[2, 4], [4, 4], [7, 4]] as [number, number][]) {
      const result = moveThumb(stops, next, gesture, 0, 7, 'drag')
      stops = result.stops
      gesture = result.gesture
    }
    expect(stops).toEqual([4, 4])
  })

  it('follows the dragged position and stops at the other bound (R6)', () => {
    // A drag from equal thumbs [4,4] down to stop 1: the lower bound follows and stops at 1.
    let gesture = noGesture
    let stops: [number, number] = [4, 4]
    for (const next of [[4, 3], [3, 2], [2, 1]] as [number, number][]) {
      const result = moveThumb(stops, next, gesture, 0, 7, 'drag')
      stops = result.stops
      gesture = result.gesture
    }
    expect(stops).toEqual([1, 4])
  })
})

describe('barClickMove', () => {
  it('moves the nearest thumb to the nearest stop', () => {
    // Thumbs on stops 1 and 4, a click at value 5: the upper thumb is
    // nearer and stop 5 is the click's nearest stop.
    expect(barClickMove([1, 4], 5, 0, 7)).toEqual({ bound: 'hi', stop: 5 })
    // A click at value 0.2: the lower thumb is nearer, stop 0 is nearest.
    expect(barClickMove([1, 4], 0.2, 0, 7)).toEqual({ bound: 'lo', stop: 0 })
  })

  it('moves the lower thumb at equal distance', () => {
    // Thumbs on stops 0 and 4, a click exactly between them: the lower thumb
    // moves, to its nearest stop 2.
    expect(barClickMove([0, 4], 2, 0, 7)).toEqual({ bound: 'lo', stop: 2 })
  })

  it('splits equal thumbs by the side of the click', () => {
    // Both thumbs on stop 4: a click left of them moves the lower bound...
    expect(barClickMove([4, 4], 1, 0, 7)).toEqual({ bound: 'lo', stop: 1 })
    // ...a click right of them moves the upper bound.
    expect(barClickMove([4, 4], 6, 0, 7)).toEqual({ bound: 'hi', stop: 6 })
  })

  it('returns a whole stop index within the bounds, whatever the click value', () => {
    expect(barClickMove([1, 4], 4.6, 0, 7)).toEqual({ bound: 'hi', stop: 5 })
    expect(barClickMove([1, 4], -3, 0, 7)).toEqual({ bound: 'lo', stop: 0 })
    expect(barClickMove([1, 4], 99, 0, 7)).toEqual({ bound: 'hi', stop: 7 })
  })
})

describe('normalizeRange', () => {
  it('sorts a reversed pair', () => {
    expect(normalizeRange(60, 15)).toEqual([15, 60])
  })

  it('splits equal thumbs by direction: toward lower values moves the lower bound', () => {
    // Both thumbs on Medium (2); a drag toward Easy (1) gives Easy \u2013 Medium.
    expect(normalizeRange(2, 1)).toEqual([1, 2])
  })

  it('splits equal thumbs by direction: toward higher values moves the upper bound', () => {
    // Both thumbs on Medium (2); a drag toward Elaborate (3) gives Medium \u2013 Elaborate.
    expect(normalizeRange(2, 3)).toEqual([2, 3])
  })
})