import { describe, expect, it, vi } from 'vitest'

// The fixed start date of the test run, see test/setup.ts (design D4 of #38).
describe('the clock of the tests', () => {
  it('starts on 23 December 2026, 12:00 local time', () => {
    const now = new Date()
    expect([now.getFullYear(), now.getMonth(), now.getDate(), now.getHours()]).toEqual([2026, 11, 23, 12])
    expect(new Date(Date.now()).getDate()).toBe(23)
  })

  it('keeps ticking', async () => {
    const before = Date.now()
    await vi.waitFor(() => expect(Date.now()).toBeGreaterThan(before))
    expect(new Date().getTime()).toBeGreaterThan(before)
  })

  it('leaves explicit dates alone', () => {
    expect(new Date(2000, 0, 2).getDate()).toBe(2)
    expect(new Date(0).getTime()).toBe(0)
  })
})
