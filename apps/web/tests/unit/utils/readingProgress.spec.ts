import { currentHeadingIndex, pageReadFraction } from '~~/app/utils/readingProgress'

import { describe, expect, it } from 'vitest'

describe('page read fraction', () => {
  it('divides the scroll offset by the scrollable distance', () => {
    expect(pageReadFraction(230, 1800, 800)).toBeCloseTo(0.23)
  })
  it('is zero when the page does not scroll', () => {
    expect(pageReadFraction(0, 600, 800)).toBe(0)
  })
  it('clamps overscroll to the 0..1 range', () => {
    expect(pageReadFraction(-20, 1800, 800)).toBe(0)
    expect(pageReadFraction(1100, 1800, 800)).toBe(1)
  })
})

describe('current heading', () => {
  it('is -1 before the first heading reaches the reading line', () => {
    expect(currentHeadingIndex([300, 900], 76)).toBe(-1)
  })
  it('is the last heading at or above the reading line', () => {
    expect(currentHeadingIndex([-400, 76, 500], 76)).toBe(1)
    expect(currentHeadingIndex([-900, -400, -10], 76)).toBe(2)
  })
  it('is -1 without headings', () => {
    expect(currentHeadingIndex([], 76)).toBe(-1)
  })
})
