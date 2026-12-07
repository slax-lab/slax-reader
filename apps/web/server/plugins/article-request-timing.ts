import { getArticleRequestTiming, startArticleRequestTiming } from '../utils/articleRequestTiming'
import { SHARE_PATH } from '../utils/shareCache'

import { getRequestURL, getResponseStatus, type H3Event } from 'h3'

function isArticleDocument(event: H3Event): boolean {
  return event.method === 'GET' && SHARE_PATH.test(getRequestURL(event).pathname)
}

export default defineNitroPlugin(nitroApp => {
  nitroApp.hooks.hook('request', event => {
    if (!isArticleDocument(event)) return
    startArticleRequestTiming(event.context.cloudflare?.request)
  })

  nitroApp.hooks.hook('beforeResponse', event => {
    const timing = getArticleRequestTiming(event)
    if (!timing || !isArticleDocument(event)) return

    console.info('content.timing', {
      scope: 'web',
      phase: 'response',
      ray_id: timing.rayId,
      status_code: getResponseStatus(event),
      cache_path: timing.cachePath,
      total_ms: Math.round(performance.now() - timing.startedAt),
      phases_ms: timing.phases
    })
  })
})
