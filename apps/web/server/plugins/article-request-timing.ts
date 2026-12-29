import { getArticleRequestTiming, startArticleRequestTiming } from '../utils/articleRequestTiming'
import { SHARE_PATH } from '../utils/shareCache'

import { ARTICLE_CACHE_TIMING } from '@slax-reader/contracts/article-rum'
import { appendResponseHeader, getRequestURL, getResponseStatus, type H3Event } from 'h3'

function isArticleDocument(event: H3Event): boolean {
  return event.method === 'GET' && SHARE_PATH.test(getRequestURL(event).pathname)
}

export default defineNitroPlugin(nitroApp => {
  nitroApp.hooks.hook('request', event => {
    if (!isArticleDocument(event)) return
    startArticleRequestTiming(event.context.cloudflare?.request)
  })

  nitroApp.hooks.hook('beforeResponse', event => {
    if (!isArticleDocument(event)) return
    const status = getResponseStatus(event)
    const cache = event.context.articleHtmlCache
    if (status === 200 && (cache === 'hit' || cache === 'miss' || cache === 'rejected' || cache === 'bypass')) {
      appendResponseHeader(event, 'Server-Timing', `${ARTICLE_CACHE_TIMING};desc="${cache}"`)
    }

    const timing = getArticleRequestTiming(event)
    if (!timing) return

    console.info('content.timing', {
      scope: 'web',
      phase: 'response',
      ray_id: timing.rayId,
      status_code: status,
      cache_path: timing.cachePath,
      total_ms: Math.round(performance.now() - timing.startedAt),
      phases_ms: timing.phases
    })
  })
})
