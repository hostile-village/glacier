import { describe, expect, it } from 'vitest'
import { normalizePauseSeconds } from '../src/lib/storage'

describe('normalizePauseSeconds', () => {
  it('moves legacy countdown values to the next five-second option', () => {
    expect([2, 7, 12, 17].map(normalizePauseSeconds)).toEqual([5, 10, 15, 20])
  })

  it('keeps values within the selectable range', () => {
    expect(normalizePauseSeconds(1)).toBe(5)
    expect(normalizePauseSeconds(300)).toBe(300)
    expect(normalizePauseSeconds(Number.NaN)).toBe(20)
  })
})
