import { DISCOVERY_PATH, discoveryCacheKey } from '../utils/discoveryCache'
import { getEdgeCache, hasSnapshotCredentials } from '../utils/shareCache'

// Anonymous Discover HTML is the same for every visitor of a host, language and theme, so it is served from the edge copy.
// Presence of a credential is enough to bypass it, even when the token is invalid.
export default defineEventHandler(async event => {
  if (event.method !== 'GET' || !DISCOVERY_PATH.test(getRequestURL(event).pathname)) return
  if (hasSnapshotCredentials(event, String(useRuntimeConfig(event).public.COOKIE_TOKEN_NAME))) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    return
  }
  const key = discoveryCacheKey(event)
  if (!key) return
  const cached = await getEdgeCache()
    ?.match(new Request(key))
    .catch(() => undefined)
  if (!cached) return
  setResponseHeader(event, 'content-type', cached.headers.get('content-type') || 'text/html; charset=utf-8')
  setResponseHeader(event, 'x-dcache', 'hit')
  return cached.text()
})
