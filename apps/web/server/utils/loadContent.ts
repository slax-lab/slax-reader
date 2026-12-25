import { ARTICLE_RAY_ID_HEADER, getArticleRequestTiming, measureArticlePhase } from './articleRequestTiming'
import { isServerTimingEnabled } from './serverTiming'
import { projectWebArticleBody } from './webArticleBody'
import { isPdfContentKey } from '@slax-reader/contracts/pdf'
import { createError, getCookie, getHeader, getResponseHeader, type H3Event, isError, setResponseHeader } from 'h3'

export interface ContentResult {
  metadata: ContentMeta
  body: string | null
  bodyVersion?: string
}

type ContentMeta = { content_key?: string | null; [key: string]: unknown }

function elapsedMs(startedAt: number): number {
  return performance.now() - startedAt
}

function appendServerTiming(event: H3Event, step: string, durationMs: number): void {
  const metric = `front_${step};dur=${Math.max(0, durationMs).toFixed(1)}`
  const current = getResponseHeader(event, 'Server-Timing')

  setResponseHeader(event, 'Server-Timing', current ? `${String(current)}, ${metric}` : metric)
}

export async function loadContent(event: H3Event, uuid: string, metadataOnly = false): Promise<ContentResult> {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const totalStartedAt = performance.now()
  const timingEnabled = isServerTimingEnabled(event)
  const timings: Record<string, number> = {}
  const diagnostic = getArticleRequestTiming(event)
  // 窄化取 OSS/BACKEND，绕开 cloudflare.env 递归类型
  const { OSS, BACKEND } = event.context.cloudflare.env as unknown as {
    OSS: { get: (key: string) => Promise<{ text: () => Promise<string>; version: string } | null> }
    BACKEND: { fetch: (input: string, init?: RequestInit) => Promise<Response> }
  }
  const config = useRuntimeConfig(event)
  const token = getCookie(event, config.public.COOKIE_TOKEN_NAME as string)

  const backendHeaders: Record<string, string> = {}
  const authorization = getHeader(event, 'authorization')
  if (authorization) backendHeaders.Authorization = authorization
  else if (token) backendHeaders.Authorization = `Bearer ${token}`
  if (diagnostic) backendHeaders[ARTICLE_RAY_ID_HEADER] = diagnostic.rayId

  const backendPromise = (async (): Promise<ContentMeta | null> => {
    const response = await measureArticlePhase(timings, diagnostic, 'backend-fetch', () =>
      BACKEND.fetch(`https://content.internal/content/meta?uuid=${encodeURIComponent(uuid)}`, { headers: backendHeaders })
    )

    const serverTiming = response.headers.get('Server-Timing')
    if (timingEnabled && serverTiming) setResponseHeader(event, 'Server-Timing', serverTiming)

    if (response.status === 404) return null
    if (response.status === 401 || response.status === 403) throw createError({ statusCode: response.status, message: 'content access denied' })
    if (!response.ok) throw new Error(`content meta returned ${response.status}`)

    const parseStartedAt = performance.now()
    try {
      return (await response.json()) as ContentMeta
    } finally {
      timings['backend-json'] = elapsedMs(parseStartedAt)
    }
  })()

  try {
    const [metaResult] = await Promise.allSettled([backendPromise])

    if (metaResult.status === 'rejected') {
      if (isError(metaResult.reason) && (metaResult.reason.statusCode === 401 || metaResult.reason.statusCode === 403)) throw metaResult.reason
      console.error(`[content] get ${uuid} failed to load metadata from BACKEND:`, metaResult.reason)
      throw createError({ statusCode: 500, message: 'content service error' })
    }
    const metadata = metaResult.value
    if (!metadata) {
      throw createError({ statusCode: 404, message: 'not found' })
    }

    if (metadataOnly || isPdfContentKey(metadata.content_key)) return { metadata, body: null }

    let body: string | null = null
    let bodyVersion: string | undefined
    const contentKey = metadata.content_key || `html/body/${uuid}.html`
    try {
      const contentBody = await measureArticlePhase(timings, diagnostic, 'r2-get', () => OSS.get(contentKey))
      if (contentBody) {
        body = await measureArticlePhase(timings, diagnostic, 'r2-body', () => contentBody.text())
        if (metadata.role === 'owner' && contentBody.version) bodyVersion = contentBody.version
      }
    } catch (error) {
      console.error(`[content] get ${uuid} failed to load its authorized body:`, error)
    }

    if (body !== null) {
      const startedAt = performance.now()
      body = await projectWebArticleBody(body, config.public.DWEB_API_BASE_URL as string)
      timings['body-projection'] = elapsedMs(startedAt)
    }

    return { metadata, body, ...(bodyVersion ? { bodyVersion } : {}) }
  } finally {
    if (timingEnabled) {
      timings.total = elapsedMs(totalStartedAt)
      for (const [step, duration] of Object.entries(timings)) appendServerTiming(event, step, duration)
    }
  }
}
