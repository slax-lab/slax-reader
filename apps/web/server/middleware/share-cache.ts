import { getArticleRequestTiming, measureArticlePhase, recordArticleCacheResult } from '../utils/articleRequestTiming'
import { isServerTimingEnabled } from '../utils/serverTiming'
import { getEdgeCache, hasSnapshotCredentials, matchesCurrentSnapshot, SHARE_PATH, visitorKey } from '../utils/shareCache'

import { getResponseHeader } from 'h3'

export default defineEventHandler(async event => {
  if (event.method !== 'GET') return
  const uuid = SHARE_PATH.exec(getRequestURL(event).pathname)?.[1]
  if (!uuid) return
  if (hasSnapshotCredentials(event, String(useRuntimeConfig(event).public.COOKIE_TOKEN_NAME))) {
    recordArticleCacheResult(event, 'bypass')
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    return
  }

  const lookupStartedAt = performance.now()
  const timingEnabled = isServerTimingEnabled(event)
  const timings: Record<string, number> = {}
  const diagnostic = getArticleRequestTiming(event)
  const setLookupTiming = () => {
    if (!timingEnabled) return
    timings['cache-lookup'] = performance.now() - lookupStartedAt
    setResponseHeader(event, 'Timing-Allow-Origin', '*')
    const current = getResponseHeader(event, 'Server-Timing')
    const metrics = Object.entries(timings).map(([step, duration]) => `front_${step};dur=${Math.max(0, duration).toFixed(1)}`)
    setResponseHeader(event, 'Server-Timing', [current, ...metrics].filter(Boolean).join(', '))
  }

  const cache = getEdgeCache()
  if (!cache) {
    recordArticleCacheResult(event, 'bypass')
    setLookupTiming()
    return
  }

  const backend = event.context.cloudflare?.env.BACKEND as unknown as Parameters<typeof matchesCurrentSnapshot>[1]

  const visitorCached = await measureArticlePhase(timings, diagnostic, 'cache-match', () => cache.match(new Request(visitorKey(event))))
  if (!visitorCached) {
    recordArticleCacheResult(event, 'miss')
    setLookupTiming()
    return
  }
  const onServerTiming = timingEnabled ? (value: string) => setResponseHeader(event, 'Server-Timing', value) : undefined
  const valid = await measureArticlePhase(timings, diagnostic, 'cache-validation', () =>
    matchesCurrentSnapshot(visitorCached, backend, uuid, undefined, 'visitor', onServerTiming, diagnostic?.rayId)
  )
  if (!valid) {
    recordArticleCacheResult(event, 'rejected')
    setLookupTiming()
    return
  }

  event.context.__isOwner = false
  setResponseHeader(event, 'content-type', visitorCached.headers.get('content-type') || 'text/html; charset=utf-8')
  setResponseHeader(event, 'x-bcache', 'hit')
  setResponseHeader(event, 'x-bcache-type', 'visitor')
  const body = await measureArticlePhase(timings, diagnostic, 'cache-body', () => visitorCached.text())
  recordArticleCacheResult(event, 'hit')
  setLookupTiming()
  return body
})
