import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMinWidth } from './useMinWidth'

type ChangeListener = (event: MediaQueryListEvent) => void

/** Stubs window.matchMedia; returns a function that fires a change event. */
function stubMatchMedia(initial: boolean) {
  const listeners: ChangeListener[] = []
  const mql = {
    matches: initial,
    media: '',
    addEventListener: (_type: string, listener: ChangeListener) => listeners.push(listener),
    removeEventListener: () => undefined,
  }
  const matchMedia = vi.fn(() => mql)
  vi.stubGlobal('matchMedia', matchMedia)
  const fire = (matches: boolean) => {
    mql.matches = matches
    for (const listener of listeners) listener({ matches } as MediaQueryListEvent)
  }
  return { matchMedia, fire }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useMinWidth', () => {
  it('queries the min-width media query and reports the initial state', () => {
    const { matchMedia } = stubMatchMedia(true)

    const matches = useMinWidth(1024)

    expect(matchMedia).toHaveBeenCalledWith('(min-width: 1024px)')
    expect(matches.value).toBe(true)
  })

  it('reports false when the window is narrower', () => {
    stubMatchMedia(false)

    expect(useMinWidth(1024).value).toBe(false)
  })

  it('updates when the window crosses the width', () => {
    const { fire } = stubMatchMedia(false)
    const matches = useMinWidth(640)

    fire(true)
    expect(matches.value).toBe(true)

    fire(false)
    expect(matches.value).toBe(false)
  })
})