// @vitest-environment happy-dom
import { SNAPSHOT_REVISION_HEADER, snapshotMetadataRevision, visitorKey } from '../../../server/utils/shareCache'

import * as h3 from 'h3'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const config = { public: { COOKIE_TOKEN_NAME: 'token' } }
vi.mock('#app/nuxt', async original => ({ ...(await original<Record<string, unknown>>()), useRuntimeConfig: () => ({ public: { COOKIE_TOKEN_NAME: 'token' } }) }))
const diagnostic = vi.hoisted(() => ({ enabled: false }))
vi.mock('../../../server/utils/serverTiming', () => ({ isServerTimingEnabled: () => diagnostic.enabled }))
const cache = { match: vi.fn(), put: vi.fn(async () => {}) }
const backend = { fetch: vi.fn() }
const metadata = { role: 'visitor', has_fork: true, fork: { status: 'unavailable' }, viewer_fork_status: null }
let lookup: ReturnType<typeof h3.toPlainHandler>
let render: (response: unknown, ctx: { event: h3.H3Event }) => Promise<void>
beforeAll(async () => {
  Object.assign(globalThis, {
    defineEventHandler: h3.defineEventHandler, getRequestURL: h3.getRequestURL,
    setResponseHeader: h3.setResponseHeader, useRuntimeConfig: () => config,
    defineNitroPlugin: (plugin: unknown) => plugin
  })
  const middleware = await import('../../../server/middleware/share-cache')
  const plugin = await import('../../../server/plugins/share-cache')
  const timingPlugin = await import('../../../server/plugins/article-request-timing')
  const timingHooks = new Map<string, (event: h3.H3Event) => void>()
  const timingRuntime = { hooks: { hook: (name: string, callback: (event: h3.H3Event) => void) => timingHooks.set(name, callback) } }
  timingPlugin.default(timingRuntime as unknown as Parameters<typeof timingPlugin.default>[0])
  const app = h3.createApp({ onRequest: timingHooks.get('request'), onBeforeResponse: timingHooks.get('beforeResponse') })
  app.use(middleware.default)
  app.use(h3.defineEventHandler(event => {
    if (h3.getRequestURL(event).pathname === '/b/refused') h3.setResponseStatus(event, 404)
    return 'fresh page'
  }))
  lookup = h3.toPlainHandler(app)
  ;(plugin.default as any)({ hooks: { hook: (_name: string, callback: typeof render) => { render = callback } } })
})
beforeEach(() => {
  vi.clearAllMocks()
  diagnostic.enabled = false
  vi.stubGlobal('caches', { default: cache })
  backend.fetch.mockImplementation(async () => Response.json(metadata))
})

afterEach(() => vi.restoreAllMocks())

it('logs one warm document and sends its platform Ray to cache validation', async () => {
  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  const ray = '0123456789abcdef-HKG'
  cache.match.mockResolvedValue(new Response('cached body', { headers: { [SNAPSHOT_REVISION_HEADER]: await snapshotMetadataRevision(metadata) } }))
  const request = new Request('https://reader.example.test/b/source', { headers: { 'CF-Ray': ray } })

  const result = await lookup({
    method: 'GET', path: '/b/source', headers: { 'x-slax-ray-id': 'spoofed' },
    context: { cloudflare: { request, env: { BACKEND: backend } } }
  })

  expect(result.body).toBe('cached body')
  expect(backend.fetch).toHaveBeenCalledWith(expect.any(String), { headers: { 'x-slax-ray-id': ray } })
  expect(info.mock.calls).toEqual([['content.timing', {
    scope: 'web', phase: 'response', ray_id: ray, status_code: 200, cache_path: 'hit', total_ms: expect.any(Number),
    phases_ms: { 'cache-match': expect.any(Number), 'cache-validation': expect.any(Number), 'cache-body': expect.any(Number) }
  }]])
  const headers = new Headers(result.headers as never)
  expect(headers.get('server-timing')).toBe('slax-article-cache;desc="hit"')
  expect(headers.get('x-slax-ray-id')).toBeNull()
})

it.each([
  ['/b/source', undefined],
  ['/b/source', 'invalid-ray'],
  ['/api/content/source', '0123456789abcdef-HKG']
])('omits document correlation for ineligible requests (%s, %s)', async (path, ray) => {
  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  cache.match.mockResolvedValue(undefined)
  const request = new Request(`https://reader.example.test${path}`, { headers: ray ? { 'CF-Ray': ray } : {} })
  const response = await lookup({
    method: 'GET', path, headers: { 'x-slax-ray-id': '0123456789abcdef-HKG' },
    context: { cloudflare: { request, env: { BACKEND: backend } } }
  })
  expect(info).not.toHaveBeenCalled()
  const marker = new Headers(response.headers as never).get('server-timing')
  expect(marker).toBe(path === '/b/source' ? 'slax-article-cache;desc="miss"' : null)
})

it.each([false, true])('times the complete warm delivery without changing production policy (%s)', async enabled => {
  diagnostic.enabled = enabled
  let now = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  try {
    const cached = new Response('neutral cached body', { headers: { [SNAPSHOT_REVISION_HEADER]: await snapshotMetadataRevision(metadata) } })
    vi.spyOn(cached, 'text').mockImplementation(async () => { now += 30; return 'neutral cached body' })
    cache.match.mockImplementation(async () => { now += 5; return cached })
    backend.fetch.mockImplementation(async () => { now += 20; return Response.json(metadata, { headers: { 'Server-Timing': 'core_access;dur=20' } }) })
    const response = await lookup({ method: 'GET', path: '/b/source', headers: {}, context: { cloudflare: { env: { BACKEND: backend } } } })
    expect(response.body).toBe('neutral cached body')
    const timing = new Headers(response.headers as never).get('server-timing')
    if (enabled) {
      expect(timing).toContain('core_access;dur=20')
      expect(timing).toContain('front_cache-match;dur=5.0')
      expect(timing).toContain('front_cache-validation;dur=20.0')
      expect(timing).toContain('front_cache-body;dur=30.0')
      expect(timing).toContain('front_cache-lookup;dur=55.0')
      expect(timing).not.toMatch(/neutral cached body|source|token/)
    } else expect(timing).toBe('slax-article-cache;desc="hit"')
  } finally { clock.mockRestore() }
})
const headersCases = [{ cookie: 'token=expired' }, { cookie: 'token=' }, { authorization: 'Bearer other-user' }, { authorization: '' }]
it.each(headersCases)('never looks up shared HTML for credential-bearing requests: %j', async headers => {
  const response = await lookup({ method: 'GET', path: '/b/source', headers, context: { cloudflare: { env: { BACKEND: backend } } } })
  expect(cache.match).not.toHaveBeenCalled()
  expect(response.body).toBe('fresh page')
  const responseHeaders = new Headers(response.headers as never)
  expect(responseHeaders.get('cache-control')).toBe('private, no-store')
  expect(responseHeaders.get('server-timing')).toBe('slax-article-cache;desc="bypass"')
})
it.each(headersCases)('never stores personalized HTML even when lookup middleware was skipped: %j', async headers => {
  const responseHeaders = new Map<string, string>()
  const event = h3.createEvent({ headers, url: '/b/source' } as never, { setHeader: (key: string, value: string) => responseHeaders.set(key, value) } as never)
  event.context.__snapshotCacheMetadata = metadata
  event.context.__isOwner = false
  const response = { statusCode: 200, body: 'private viewer state', headers: {} as Record<string, string> }
  await render(response, { event })
  expect(cache.put).not.toHaveBeenCalled()
  expect(responseHeaders.get('Cache-Control')).toBe('private, no-store')
  expect(response.headers['cache-control']).toBe('private, no-store')
})
it('revalidates anonymous cached HTML and rejects revoked access', async () => {
  cache.match.mockImplementation(async () => new Response('neutral cached page', { headers: { [SNAPSHOT_REVISION_HEADER]: await snapshotMetadataRevision(metadata) } }))
  const request = { method: 'GET', path: '/b/source', headers: {}, context: { cloudflare: { env: { BACKEND: backend } } } }
  expect((await lookup(request)).body).toBe('neutral cached page')
  backend.fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  expect((await lookup(request)).body).toBe('fresh page')
})
it('stores only the anonymous visitor variant', async () => {
  const event = h3.createEvent({ headers: {}, url: '/b/source' } as never, { setHeader: vi.fn() } as never)
  event.context.__snapshotCacheMetadata = metadata
  await render({ statusCode: 200, body: 'neutral page', headers: {} }, { event })
  expect(cache.put).toHaveBeenCalledOnce()
  expect(cache.put.mock.calls[0][0].url).toContain('?t=visitor')
})

it.each([401, 403, 404, 500])('does not serve warmed HTML after metadata returns %s', async status => {
  cache.match.mockResolvedValue(new Response('old cached body', { headers: { [SNAPSHOT_REVISION_HEADER]: await snapshotMetadataRevision(metadata) } }))
  backend.fetch.mockResolvedValue(new Response(null, { status }))
  const response = await lookup({ method: 'GET', path: '/b/source', headers: {}, context: { cloudflare: { env: { BACKEND: backend } } } })
  expect(response.body).toBe('fresh page')
  expect(new Headers(response.headers as never).get('x-bcache')).not.toBe('hit')
})

it.each([
  { ...metadata, role: 'owner' },
  { ...metadata, title: 'Current title' },
  { ...metadata, author: null },
  { ...metadata, mark_list: [] },
  { ...metadata, content_key: 'html/body/current.html' }
])('does not serve an outdated presentation revision: %j', async current => {
  diagnostic.enabled = true
  cache.match.mockResolvedValue(new Response('old cached body', { headers: { [SNAPSHOT_REVISION_HEADER]: await snapshotMetadataRevision(metadata) } }))
  backend.fetch.mockResolvedValue(Response.json(current, { headers: { 'Server-Timing': 'core_access;dur=20' } }))
  const response = await lookup({ method: 'GET', path: '/b/source', headers: {}, context: { cloudflare: { env: { BACKEND: backend } } } })
  expect(response.body).toBe('fresh page')
  const timing = new Headers(response.headers as never).get('server-timing')
  expect(timing).toContain('front_cache-validation;dur=')
  expect(timing).not.toContain('core_access')
})

it('keeps ten-minute expiry and separates the HTML variants', async () => {
  const event = h3.createEvent({ headers: {}, url: '/b/source' } as never, { setHeader: vi.fn() } as never)
  event.context.__snapshotCacheMetadata = metadata
  await render({ statusCode: 200, body: 'projected page', headers: {} }, { event })
  const [key, stored] = cache.put.mock.calls[0]
  expect(key.url).toBe('https://__bcache.slax__/v2/b/source?t=visitor&host=localhost&locale=en&theme=light')
  expect(stored.headers.get('cache-control')).toBe('public, max-age=600')
  expect(stored.headers.has('server-timing')).toBe(false)
})

it('keeps explicit article locales separate despite conflicting preference cookies', async () => {
  for (const lang of ['en', 'zh']) {
    const event = h3.createEvent({ headers: { cookie: 'i18n_redirected=en' }, url: '/' + lang + '/b/source' } as never, { setHeader: vi.fn() } as never)
    event.context.__snapshotCacheMetadata = metadata
    await render({ statusCode: 200, body: 'projected page', headers: {} }, { event })
    expect(cache.put.mock.calls.at(-1)![0].url).toContain('/' + lang + '/b/source?t=visitor&host=localhost&locale=' + lang)
  }
})

it('isolates visitor hydration with and without a matching public preference', () => {
  const key = (cookie: string) => visitorKey(h3.createEvent({ headers: { cookie }, url: '/b/source' } as never, {} as never))
  expect(key('i18n_redirected=en')).not.toBe(key('i18n_redirected=en; slax_public_language=en'))
})

it('labels rendered replacements of rejected cache entries and skips failed documents', async () => {
  cache.match.mockImplementation(async () => new Response('stale', { headers: { [SNAPSHOT_REVISION_HEADER]: 'outdated' } }))
  const context = { cloudflare: { env: { BACKEND: backend } } }
  const rendered = await lookup({ method: 'GET', path: '/b/source', headers: {}, context })
  expect(rendered.body).toBe('fresh page')
  expect(new Headers(rendered.headers as never).get('server-timing')).toBe('slax-article-cache;desc="rejected"')

  const refused = await lookup({ method: 'GET', path: '/b/refused', headers: {}, context })
  expect(refused.status).toBe(404)
  expect(new Headers(refused.headers as never).has('server-timing')).toBe(false)
})
