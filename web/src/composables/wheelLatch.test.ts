import { describe, expect, it } from 'vitest'
import { claimWheel } from './wheelLatch'

describe('claimWheel', () => {
  it('keeps a gesture with the area it began over', () => {
    expect(claimWheel('map', 1000)).toBe(true)
    expect(claimWheel('panorama', 1100)).toBe(false)
    expect(claimWheel('panorama', 1350)).toBe(false) // still the map's: each event extends the gesture
    expect(claimWheel('map', 1400)).toBe(true)
  })
  it('lets another area take over after a pause', () => {
    expect(claimWheel('map', 5000)).toBe(true)
    expect(claimWheel('panorama', 5400)).toBe(true)
    expect(claimWheel('map', 5500)).toBe(false)
  })
})
