import { ARTICLE_CACHE_TIMING, type ArticleCacheResult, type ArticleRumObservation } from '@slax-reader/contracts/article-rum'

const canaries = new Map<string, ArticleRumObservation['cohort']>([
  ['/b/e7363c49-57bd-428d-8e6b-99ab7727e8d7', 'paragraph'],
  ['/b/b6f0d6ed-df81-49d7-a007-f03a87c8f32b', 'title'],
  ['/b/db7206ff-642d-4615-a6ec-e191dfa0bff1', 'wechat'],
  ['/b/ea02a6ad-22e9-49ec-bd63-1fb22bf98f75', 'podcast'],
  ['/b/a3b123af-27fc-4d12-b329-d8c4fd26b3f6', 'x-long-form']
])

export function articleRumCohort(pathname: string): ArticleRumObservation['cohort'] | undefined {
  if (!/^\/(?:(?:en|zh)\/)?b\/[^/]+\/?$/.test(pathname)) return
  return canaries.get(pathname.replace(/^\/(?:en|zh)\//, '/').replace(/\/$/, '')) ?? 'other'
}

export function articleRumAudience(ua: string): Pick<ArticleRumObservation, 'device' | 'browser'> {
  const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? 'tablet' : /Mobile|iPhone/i.test(ua) ? 'mobile' : 'desktop'
  let browser: ArticleRumObservation['browser'] = 'other'
  if (/MicroMessenger/i.test(ua)) browser = 'wechat'
  // iOS brand tokens alone do not identify the rendering engine.
  else if (/CriOS|FxiOS|EdgiOS/i.test(ua)) browser = 'other'
  else if (/Firefox/i.test(ua)) browser = 'firefox'
  else if (/Chromium|Chrome|Edg/i.test(ua)) browser = 'chromium'
  else if (/Safari/i.test(ua)) browser = 'safari'
  return { device, browser }
}

export type ArticleNavigationTiming = PerformanceNavigationTiming & {
  activationStart?: number
  deliveryType?: string
}

export function articleNavigationCache(navigation: ArticleNavigationTiming): ArticleCacheResult {
  // Resource Timing reports 300 bytes for an HTTP-cache revalidation with a retained body.
  if (!(navigation.transferSize > 300) || navigation.deliveryType || navigation.responseStatus === 304 ||
    (navigation.activationStart ?? 0) > 0) return 'unknown'
  const hints = navigation.serverTiming?.filter(timing => timing.name === ARTICLE_CACHE_TIMING)
  const cache = hints?.length === 1 ? hints[0]?.description : undefined
  return cache === 'hit' || cache === 'miss' || cache === 'rejected' || cache === 'bypass' ? cache : 'unknown'
}

export function articleFinalLcp(candidates: readonly LargestContentfulPaint[], stopAt: number): LargestContentfulPaint | undefined {
  for (let index = candidates.length - 1; index >= 0; index--) {
    const entry = candidates[index]
    if (entry && entry.startTime < stopAt) return entry
  }
}

type BrowserTimings = Pick<ArticleRumObservation, 'ttfb_ms' | 'lcp_ms' | 'candidate' | 'phases'>

export function articleBrowserTimings(
  navigation: PerformanceNavigationTiming,
  entry?: LargestContentfulPaint,
  resources?: (url: string) => PerformanceResourceTiming[]
): BrowserTimings | undefined {
  const max = 600_000
  const ttfb = Math.round(navigation.responseStart)
  if (!(ttfb > 0 && ttfb <= max)) return
  const empty = { ttfb_ms: ttfb, lcp_ms: null, candidate: null, phases: null }
  if (!entry) return empty
  const lcp = Math.round(entry.startTime)
  if (!(lcp >= ttfb && lcp <= max)) return empty

  if (!entry.url) {
    return { ttfb_ms: ttfb, lcp_ms: lcp, candidate: 'text', phases: { discovery_ms: 0, download_ms: 0, render_ms: lcp - ttfb } }
  }

  const candidate = entry.element?.tagName === 'VIDEO' ? 'other' : 'image'
  const result = { ttfb_ms: ttfb, lcp_ms: lcp, candidate, phases: null } as const
  const loadedAt = entry.loadTime || entry.startTime
  const matches = resources?.(entry.url).filter(timing => timing.name === entry.url &&
    timing.responseEnd > 0 && timing.responseEnd <= loadedAt &&
    timing.responseEnd >= (timing.requestStart || timing.startTime))
  const resource = matches?.length === 1 ? matches[0] : undefined
  if (!resource) return result
  const start = Math.min(lcp, Math.max(ttfb, Math.round(resource.requestStart || resource.startTime)))
  const end = Math.min(lcp, Math.max(start, Math.round(resource.responseEnd)))
  return {
    ...result,
    phases: { discovery_ms: start - ttfb, download_ms: end - start, render_ms: lcp - end }
  }
}
