import { DISCOVERY_HTML_MAX_AGE, DISCOVERY_PATH, discoveryCacheKey, discoveryLocale, renderedLocale } from '../utils/discoveryCache'
import { getEdgeCache, hasSnapshotCredentials } from '../utils/shareCache'

import { getCookie, getRequestHeader, type H3Event } from 'h3'

type RenderResponse = { statusCode?: number; body?: unknown; headers?: Record<string, string> }

export default defineNitroPlugin(nitroApp => {
  nitroApp.hooks.hook('render:response', async (response: unknown, ctx: { event?: unknown }) => {
    const event = ctx?.event as H3Event | undefined
    if (!event || event.method !== 'GET' || !DISCOVERY_PATH.test(getRequestURL(event).pathname)) return
    const rendered = response as RenderResponse
    if (hasSnapshotCredentials(event, String(useRuntimeConfig(event).public.COOKIE_TOKEN_NAME))) {
      if (rendered.headers) rendered.headers['cache-control'] = 'private, no-store'
      return
    }
    if (rendered.statusCode !== 200 || typeof rendered.body !== 'string') return
    // A language detection that differs from the i18n module's only skips the copy, never serves the wrong language
    if (renderedLocale(rendered.body) !== discoveryLocale(getCookie(event, 'i18n_redirected'), getRequestHeader(event, 'accept-language'))) return
    const key = discoveryCacheKey(event)
    const cache = getEdgeCache()
    if (!key || !cache) return
    setResponseHeader(event, 'x-dcache', 'store')
    const headers = new Headers({
      'content-type': rendered.headers?.['content-type'] || 'text/html; charset=utf-8',
      'cache-control': `public, max-age=${DISCOVERY_HTML_MAX_AGE}`
    })
    const stored = cache.put(new Request(key), new Response(rendered.body, { status: 200, headers })).catch(() => {})
    const waitUntil = event.context.cloudflare?.context?.waitUntil
    if (waitUntil) waitUntil.call(event.context.cloudflare.context, stored)
  })
})
