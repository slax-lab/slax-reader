export const ARTICLE_CACHE_TIMING = 'slax-article-cache'
export const ARTICLE_RUM_PATH = '/rum/article-navigation'
export const ARTICLE_CACHE_RESULTS = ['hit', 'miss', 'rejected', 'bypass', 'unknown'] as const
export const ARTICLE_RUM_DEVICES = ['mobile', 'tablet', 'desktop'] as const
export const ARTICLE_RUM_BROWSERS = ['chromium', 'safari', 'firefox', 'wechat', 'other'] as const
export const ARTICLE_RUM_COHORTS = ['paragraph', 'title', 'wechat', 'podcast', 'x-long-form', 'other'] as const
export const ARTICLE_RUM_CANDIDATES = ['text', 'image', 'other'] as const
export const ARTICLE_RUM_PHASES = ['discovery_ms', 'download_ms', 'render_ms'] as const

export type ArticleCacheResult = (typeof ARTICLE_CACHE_RESULTS)[number]
export type ArticleRumPhases = Record<(typeof ARTICLE_RUM_PHASES)[number], number>

export interface ArticleRumObservation {
  version: 1
  build: string
  html_cache: ArticleCacheResult
  device: (typeof ARTICLE_RUM_DEVICES)[number]
  browser: (typeof ARTICLE_RUM_BROWSERS)[number]
  cohort: (typeof ARTICLE_RUM_COHORTS)[number]
  ttfb_ms: number
  lcp_ms: number | null
  candidate: (typeof ARTICLE_RUM_CANDIDATES)[number] | null
  phases: ArticleRumPhases | null
}
