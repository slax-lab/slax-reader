import { discoveryEntry, furthestVisiblePosition, reachedScrollDepths } from '../../../app/utils/discoveryAnalytics'

import { describe, expect, it } from 'vitest'

describe('discoveryEntry', () => {
  it('keeps the referrer host and the campaign parameters, never the full addresses', () => {
    expect(discoveryEntry('https://r.slax.com/discovery?utm_source=newsletter&utm_medium=email&utm_campaign=%20winter%20&ref=x', 'https://news.ycombinator.com/item?id=1')).toEqual(
      {
        referrer_host: 'news.ycombinator.com',
        utm_source: 'newsletter',
        utm_medium: 'email',
        utm_campaign: 'winter'
      }
    )
  })

  it('omits what is missing, blank or malformed, and caps long values', () => {
    expect(discoveryEntry('https://r.slax.com/discovery?utm_source=%20', '')).toEqual({})
    expect(discoveryEntry('not a url', 'not a url either')).toEqual({})
    expect(discoveryEntry(`https://r.slax.com/discovery?utm_campaign=${'x'.repeat(100)}`, '').utm_campaign).toHaveLength(64)
  })
})

describe('reachedScrollDepths', () => {
  it('lists the marks the bottom of the viewport has passed', () => {
    expect(reachedScrollDepths(500, 2400)).toEqual([])
    expect(reachedScrollDepths(600, 2400)).toEqual([25])
    expect(reachedScrollDepths(1800, 2400)).toEqual([25, 50, 75])
  })

  it('counts the end of the page despite sub-pixel rounding, and a page that fits the window', () => {
    expect(reachedScrollDepths(2390, 2400)).toEqual([25, 50, 75, 100])
    expect(reachedScrollDepths(900, 700)).toEqual([25, 50, 75, 100])
    expect(reachedScrollDepths(900, 0)).toEqual([])
  })
})

describe('furthestVisiblePosition', () => {
  const items = [0, 120, 240, 360].map(left => ({ left, width: 100 }))

  it('returns the last item wholly inside the visible part of the strip', () => {
    expect(furthestVisiblePosition(items, 0, 230)).toBe(1)
    expect(furthestVisiblePosition(items, 130, 230)).toBe(2)
    expect(furthestVisiblePosition(items, 260, 230)).toBe(3)
  })

  it('tolerates a pixel of rounding and returns -1 when nothing fits', () => {
    expect(furthestVisiblePosition(items, 121, 219)).toBe(2)
    expect(furthestVisiblePosition(items, 10, 50)).toBe(-1)
    expect(furthestVisiblePosition([], 0, 230)).toBe(-1)
  })
})
