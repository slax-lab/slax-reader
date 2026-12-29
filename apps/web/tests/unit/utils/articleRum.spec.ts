import { articleBrowserTimings, articleFinalLcp, articleNavigationCache, articleRumAudience, articleRumCohort } from '~/utils/articleRum'

import { describe, expect, it } from 'vitest'

const nav = (overrides: Partial<Parameters<typeof articleNavigationCache>[0]> = {}) => ({
  transferSize: 1000,
  responseStart: 350,
  activationStart: 0,
  serverTiming: [{ name: 'slax-article-cache', description: 'hit', duration: 0 }],
  ...overrides
}) as PerformanceNavigationTiming

function lcp(url: string) {
  return { url, startTime: 1400, loadTime: 1300 } as LargestContentfulPaint
}

const timings = (resource?: Partial<PerformanceResourceTiming>) => () =>
  resource ? [resource as PerformanceResourceTiming] : []

describe('article-navigation rum', () => {
  it('uses only the document-specific cache decision', () => {
    expect(articleNavigationCache(nav())).toBe('hit')
    expect(articleNavigationCache(nav({ transferSize: 0 }))).toBe('unknown')
    expect(articleNavigationCache(nav({ transferSize: 300, responseStatus: 200 }))).toBe('unknown')
    expect(articleNavigationCache(nav({ deliveryType: 'cache' }))).toBe('unknown')
    expect(articleNavigationCache(nav({ deliveryType: 'navigational-prefetch' }))).toBe('unknown')
    expect(articleNavigationCache(nav({ responseStatus: 304 }))).toBe('unknown')
    expect(articleNavigationCache(nav({ activationStart: 100 }))).toBe('unknown')
    expect(articleNavigationCache(nav({ serverTiming: [] }))).toBe('unknown')
    const markers = nav().serverTiming
    expect(articleNavigationCache(nav({ serverTiming: [...markers, ...markers] }))).toBe('unknown')
    expect(articleNavigationCache(nav({ serverTiming: [{ ...markers[0]!, description: 'miss' }] }))).toBe('miss')
  })

  it('selects the last candidate painted before the boundary on engines without findLast', () => {
    const findLast = Object.getOwnPropertyDescriptor(Array.prototype, 'findLast')
    delete (Array.prototype as { findLast?: unknown }).findLast
    try {
      const entries = [800, 1200, 1600].map(startTime => ({ startTime }) as LargestContentfulPaint)
      expect(articleFinalLcp(entries, 1500)).toBe(entries[1])
      expect(articleFinalLcp(entries, 800)).toBeUndefined()
      expect(articleFinalLcp([], Infinity)).toBeUndefined()
    } finally {
      if (findLast) Object.defineProperty(Array.prototype, 'findLast', findLast)
    }
  })

  it('derives additive text and image phases from one navigation', () => {
    expect(articleBrowserTimings(nav(), lcp(''))).toEqual({
      ttfb_ms: 350, lcp_ms: 1400, candidate: 'text', phases: { discovery_ms: 0, download_ms: 0, render_ms: 1050 }
    })
    expect(articleBrowserTimings(nav(), lcp('/hero'), timings({ name: '/hero', startTime: 320, requestStart: 500, responseEnd: 1050 }))).toEqual({
      ttfb_ms: 350, lcp_ms: 1400, candidate: 'image', phases: { discovery_ms: 150, download_ms: 550, render_ms: 350 }
    })
  })

  it('does not treat unavailable, mismatched or later image timing as zero loading', () => {
    for (const resource of [undefined, { name: '/other', startTime: 600, responseEnd: 900 }, { name: '/hero', startTime: 1500, responseEnd: 1700 }]) {
      expect(articleBrowserTimings(nav(), lcp('/hero'), timings(resource))?.phases).toBeNull()
    }
    expect(articleBrowserTimings(nav())?.lcp_ms).toBeNull()
  })

  it('keeps LCP but withholds phases when same-URL requests cannot be attributed', () => {
    const first = { name: '/hero', startTime: 320, requestStart: 500, responseEnd: 1050 } as PerformanceResourceTiming
    const repeat = { ...first, requestStart: 1120, responseEnd: 1250 }
    const result = articleBrowserTimings(nav(), lcp('/hero'), () => [first, repeat])
    expect(result).toMatchObject({ lcp_ms: 1400, candidate: 'image', phases: null })
    expect(articleBrowserTimings(nav(), lcp('/hero'), () => [first, { ...repeat, responseEnd: 1450 }])?.phases?.download_ms).toBe(550)
  })

  it('renders only bounded audience and approved public cohort values into analytics', () => {
    expect(articleRumCohort('/en/b/e7363c49-57bd-428d-8e6b-99ab7727e8d7/')).toBe('paragraph')
    expect(articleRumCohort('/b/private-looking-page')).toBe('other')
    expect(articleRumCohort('/bookmarks/private')).toBeUndefined()
    expect(articleRumAudience('Android Mobile Chrome/135.0 MicroMessenger')).toEqual({ device: 'mobile', browser: 'wechat' })
    for (const brand of ['CriOS', 'EdgiOS', 'FxiOS']) {
      expect(articleRumAudience('iPhone Safari/605.1.15 ' + brand)).toEqual({ device: 'mobile', browser: 'other' })
    }
  })
})
