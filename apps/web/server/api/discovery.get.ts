import { isServerTimingEnabled } from '../utils/serverTiming'

import type { CollectionDiscovery } from '@slax-reader/contracts/collections'
import { appendResponseHeader, createError, getCookie, getRequestHeader, setResponseHeader } from 'h3'

type ApiBody = { code?: number; data?: CollectionDiscovery }

const speedtestOrigin = 'https://global.fakeoai.me'

const rejected = (status: number, body: ApiBody | null) => [401, 403].includes(status) || [401, 403].includes(body?.code ?? 0)

// Public Discover data; a session cookie only adds subscription state and personal ranking
export default defineEventHandler(async event => {
  const config = useRuntimeConfig(event)
  const token = getCookie(event, config.public.COOKIE_TOKEN_NAME as string)
  const url = `${String(config.public.DWEB_API_BASE_URL || '').replace(/\/$/, '')}/v1/recommendations/discovery`

  const load = async (authorization?: string) => {
    try {
      const response = await fetch(url, { headers: authorization ? { Authorization: authorization } : {} })
      return { status: response.status, timing: response.headers.get('Server-Timing'), body: (await response.json().catch(() => null)) as ApiBody | null }
    } catch (error) {
      console.error('[discovery] API request failed:', error)
      throw createError({ statusCode: 502, message: 'discovery upstream error' })
    }
  }

  let result = await load(token ? `Bearer ${token}` : undefined)
  // An expired or revoked session must not hide the public page
  if (token && rejected(result.status, result.body)) result = await load()
  if (result.status !== 200 || result.body?.code !== 200 || !result.body.data) throw createError({ statusCode: 502, message: 'discovery upstream error' })

  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  appendResponseHeader(event, 'Vary', 'Origin')
  // A rejected session can fall back to a public feed. Keep that request outside the grant too.
  if (
    event.method === 'GET' &&
    getRequestHeader(event, 'origin') === speedtestOrigin &&
    !token &&
    !getRequestHeader(event, 'authorization') &&
    result.body.data.signed_in === false &&
    result.body.data.personalized === false
  ) {
    setResponseHeader(event, 'Access-Control-Allow-Origin', speedtestOrigin)
    setResponseHeader(event, 'Timing-Allow-Origin', speedtestOrigin)
  }
  // The API reports its stages outside production; pass them on for diagnosis
  if (result.timing && isServerTimingEnabled(event)) setResponseHeader(event, 'Server-Timing', result.timing)
  return result.body.data
})
