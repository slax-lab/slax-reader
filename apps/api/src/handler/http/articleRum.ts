import {
  ARTICLE_CACHE_RESULTS,
  ARTICLE_RUM_BROWSERS,
  ARTICLE_RUM_CANDIDATES,
  ARTICLE_RUM_COHORTS,
  ARTICLE_RUM_DEVICES,
  ARTICLE_RUM_PHASES,
  type ArticleRumObservation
} from '@slax-reader/contracts/article-rum'

import { deploymentOrigin } from '@/utils/deploymentOrigin'
import { readBoundedBody } from '@/utils/requestUtils'

const MAX_BODY_BYTES = 1024
const MAX_MS = 600_000
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const metric = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_MS
const member = <T extends string>(values: readonly T[], value: unknown): value is T => typeof value === 'string' && values.some(item => item === value)

function parseObservation(raw: unknown): ArticleRumObservation | undefined {
  if (!record(raw) || Object.keys(raw).length !== 10) return
  const { version, build, html_cache, device, browser, cohort, ttfb_ms, lcp_ms, candidate, phases } = raw
  if (
    version !== 1 ||
    typeof build !== 'string' ||
    !/^[A-Za-z0-9_-]{1,80}$/.test(build) ||
    !member(ARTICLE_CACHE_RESULTS, html_cache) ||
    !member(ARTICLE_RUM_DEVICES, device) ||
    !member(ARTICLE_RUM_BROWSERS, browser) ||
    !member(ARTICLE_RUM_COHORTS, cohort) ||
    !metric(ttfb_ms)
  )
    return
  const observation = { version: 1 as const, build, html_cache, device, browser, cohort, ttfb_ms }
  if (lcp_ms === null && candidate === null && phases === null) {
    return { ...observation, lcp_ms, candidate, phases }
  }
  if (!metric(lcp_ms) || lcp_ms < ttfb_ms || !member(ARTICLE_RUM_CANDIDATES, candidate)) return
  if (phases === null) return { ...observation, lcp_ms, candidate, phases }
  if (!record(phases) || Object.keys(phases).length !== ARTICLE_RUM_PHASES.length) return
  const { discovery_ms, download_ms, render_ms } = phases
  if (!metric(discovery_ms) || !metric(download_ms) || !metric(render_ms)) return
  if (ttfb_ms + discovery_ms + download_ms + render_ms !== lcp_ms) return
  if (candidate === 'text' && (discovery_ms !== 0 || download_ms !== 0)) return
  return { ...observation, lcp_ms, candidate, phases: { discovery_ms, download_ms, render_ms } }
}

export async function handleArticleRum(request: Request, frontEndUrl: string | undefined): Promise<Response> {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' })
  const origin = request.headers.get('Origin')
  if (!origin || origin !== deploymentOrigin(frontEndUrl)) return new Response(null, { status: 403, headers })
  headers.set('Access-Control-Allow-Origin', origin)
  if (request.method !== 'POST') return new Response(null, { status: 405, headers })
  if (request.headers.has('Cookie') || request.headers.has('Authorization') || request.headers.has('X-API-Key')) {
    return new Response(null, { status: 400, headers })
  }
  if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'text/plain') {
    return new Response(null, { status: 415, headers })
  }
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return new Response(null, { status: 413, headers })
  const bot = request.cf?.botManagement
  if (record(bot) && bot.verifiedBot === true) return new Response(null, { status: 204, headers })

  let observation: ArticleRumObservation | undefined
  try {
    const body = await readBoundedBody(request, MAX_BODY_BYTES)
    observation = parseObservation(JSON.parse(new TextDecoder().decode(body)))
  } catch {
    return new Response(null, { status: 400, headers })
  }
  if (!observation) return new Response(null, { status: 400, headers })

  const { phases, ...fields } = observation
  const region = request.cf?.continent
  console.info({
    event: 'article.cache_rum',
    ...fields,
    ...phases,
    region: member(['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA'] as const, region) ? region : 'unknown'
  })
  return new Response(null, { status: 204, headers })
}
