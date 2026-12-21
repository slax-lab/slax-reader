import { ARTICLE_RAY_ID_HEADER } from './articleRequestTiming'
import { discoveryTheme, publicLocaleKey } from './discoveryCache'
import { getCookie, getHeader, getRequestHost, getRequestURL, type H3Event } from 'h3'

export const SHARE_PATH = /^\/(?:(?:en|zh)\/)?b\/([^/]+)\/?$/
export const BCACHE_MAX_AGE = 600 // 10 分钟
/** Presence matters even when a credential is invalid; JWT decoding is not authorization. */
export function hasSnapshotCredentials(event: H3Event, cookieName: string): boolean {
  return getCookie(event, cookieName) !== undefined || getHeader(event, 'authorization') !== undefined
}

export function visitorKey(event: H3Event): string {
  const theme = discoveryTheme(getCookie(event, 'slax-color-mode'))
  return `https://__bcache.slax__/v2${getRequestURL(event).pathname}?t=visitor&host=${encodeURIComponent(getRequestHost(event))}&locale=${publicLocaleKey(event)}&theme=${theme}`
}

export function getEdgeCache(): Cache | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = (globalThis as any).caches
  return c?.default ?? null
}

export const SNAPSHOT_REVISION_HEADER = 'x-snapshot-revision'

export async function snapshotMetadataRevision(metadata: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(metadata))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('')
}

/** Cached HTML is usable only while its authorization, policy and presentation remain current. */
export async function matchesCurrentSnapshot(
  cached: Response,
  backend: { fetch: (url: string, init: RequestInit) => Promise<Response> },
  uuid: string,
  token: string | undefined,
  role: 'owner' | 'visitor',
  onServerTiming?: (value: string) => void,
  rayId?: string
): Promise<boolean> {
  const revision = cached.headers.get(SNAPSHOT_REVISION_HEADER)
  if (!revision) return false
  try {
    const headers: Record<string, string> = {}
    if (token) headers.Authorization = `Bearer ${token}`
    if (rayId) headers[ARTICLE_RAY_ID_HEADER] = rayId
    const response = await backend.fetch(`https://content.internal/content/meta?uuid=${encodeURIComponent(uuid)}`, { headers })
    if (!response.ok) return false
    const metadata = (await response.json()) as { role?: string }
    if (metadata.role !== role || (await snapshotMetadataRevision(metadata)) !== revision) return false
    const serverTiming = response.headers.get('Server-Timing')
    if (serverTiming) onServerTiming?.(serverTiming)
    return true
  } catch {
    return false
  }
}
