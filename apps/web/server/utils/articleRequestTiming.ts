import type { ArticleCacheResult } from '@slax-reader/contracts/article-rum'
import type { H3Event } from 'h3'

export const ARTICLE_RAY_ID_HEADER = 'x-slax-ray-id'

type ArticlePhase = 'cache-match' | 'cache-validation' | 'cache-body' | 'backend-fetch' | 'r2-get' | 'r2-body'

type ObservedArticleCacheResult = Exclude<ArticleCacheResult, 'unknown'>

interface ArticleRequestTiming {
  rayId: string
  startedAt: number
  cachePath: ObservedArticleCacheResult
  phases: Partial<Record<ArticlePhase, number>>
}

const articleTimings = new WeakMap<Request, ArticleRequestTiming>()

export function startArticleRequestTiming(request?: Request): ArticleRequestTiming | undefined {
  const rayId = request?.headers.get('CF-Ray')
  if (!request || !rayId || !/^[0-9a-f]{8,32}(?:-[a-z]{3})?$/i.test(rayId)) return

  const timing: ArticleRequestTiming = { rayId, startedAt: performance.now(), cachePath: 'bypass', phases: {} }
  articleTimings.set(request, timing)
  return timing
}

export function getArticleRequestTiming(event: H3Event): ArticleRequestTiming | undefined {
  // Nitro carries the original Cloudflare Request into its local SSR content fetch.
  const request = event.context.cloudflare?.request
  return request ? articleTimings.get(request) : undefined
}

export function recordArticleCacheResult(event: H3Event, result: ObservedArticleCacheResult): void {
  event.context.articleHtmlCache = result
  const diagnostic = getArticleRequestTiming(event)
  if (diagnostic) diagnostic.cachePath = result
}

export async function measureArticlePhase<T>(
  timings: Record<string, number>,
  diagnostic: ArticleRequestTiming | undefined,
  phase: ArticlePhase,
  operation: () => Promise<T>
): Promise<T> {
  const startedAt = performance.now()
  try {
    const result = await operation()
    timings[phase] = performance.now() - startedAt
    return result
  } finally {
    if (diagnostic) diagnostic.phases[phase] = Math.round(timings[phase] ?? (performance.now() - startedAt))
  }
}
