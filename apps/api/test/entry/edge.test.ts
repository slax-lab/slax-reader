import { describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  handleImageProxy: vi.fn().mockResolvedValue(new Response('image', { headers: { 'content-type': 'image/jpeg' } }))
}))

vi.mock('cloudflare:workers', () => ({ WorkerEntrypoint: class {}, DurableObject: class {} }))
vi.mock('@/handler/http/imageProxy', () => ({ handleImageProxy: mocks.handleImageProxy }))

import edge from '@/entry/edge'
import { AI_ROUTES, isAiRoute } from '@/const/routes'
import { Auth } from '@/utils/jwt'
import { auth } from '@/middleware/auth'
import { ContextManager } from '@/utils/context'
import { Hashid } from '@/utils/hashids'
import { EDGE_SECRET_HEADER, EDGE_IDENTITY_HEADER } from '@/const/edge'

describe('edge routing', () => {
  test('keeps the queue, cron and email triggers it already owns and forwards each to Core jobs', () => {
    expect(Object.keys(edge).sort()).toEqual(['email', 'fetch', 'queue', 'scheduled'])
  })
  test('forwards Reader identity verified by Core and strips the external bearer', async () => {
    const env = {
      JWT_SECRET_TEXT: 'test-secret-32-bytes-minimum-long-string',
      JWT_ALGORITHMS: 'HS256',
      JWT_ISSUER: 'test',
      JWT_EXPIRES: '3600',
      HASH_IDS_SALT: 'test',
      EDGE_SHARED_SECRET: 'shared'
    } as unknown as Env
    const downstream = new ContextManager({} as ExecutionContext, env)
    const coreFetch = vi.fn(async (request: Request) => {
      await auth(request, downstream, {
        resolve: () => ({ $queryRaw: async () => [{ id: 1 }] })
      } as never)
      return new Response('authenticated')
    })
    env.CORE = { fetch: coreFetch } as never
    const token = await new Auth(env).sign({ id: String(new Hashid(env).encodeId(1)), email: 'user@example.com', lang: 'en' })
    const response = await edge.fetch(
      new Request('https://api-reader.slax.com/v1/user/me', { headers: { Authorization: `Bearer ${token}`, Host: 'untrusted.example', [EDGE_IDENTITY_HEADER]: 'forged' } }),
      env,
      {} as ExecutionContext
    )
    expect(await response.text()).toBe('authenticated')
    expect(downstream.getUserId()).toBe(1)
    const forwarded = coreFetch.mock.calls[0][0]
    expect(forwarded.headers.has('Authorization')).toBe(false)
    expect(forwarded.headers.get(EDGE_SECRET_HEADER)).toBe('shared')
  })

  test('cannot bypass rate limiting with external trusted-edge headers', async () => {
    const limit = vi.fn().mockResolvedValue({ success: false })
    const coreFetch = vi.fn()
    const env = {
      JWT_SECRET_TEXT: 'test-secret-32-bytes-minimum-long-string',
      JWT_ALGORITHMS: 'HS256',
      JWT_ISSUER: 'test',
      JWT_EXPIRES: '3600',
      HASH_IDS_SALT: 'test',
      EDGE_SHARED_SECRET: 'shared',
      BOOKMARK_ADD_RATE_LIMITER: { limit },
      CORE: { fetch: coreFetch }
    } as unknown as Env
    const token = await new Auth(env).sign({ id: String(new Hashid(env).encodeId(1)), email: 'user@example.com', lang: 'en' })
    const request = new Request('https://api-reader.slax.com/v1/bookmark/add', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, [EDGE_SECRET_HEADER]: 'shared', [EDGE_IDENTITY_HEADER]: 'forged' }
    })
    const response = await edge.fetch(request, env, {} as ExecutionContext)
    expect(response.status).toBe(429)
    expect(limit).toHaveBeenCalledWith({ key: 'uid:1' })
    expect(coreFetch).not.toHaveBeenCalled()
  })

  test('routes the anonymous article timing event to Edge without auth or Core', async () => {
    const coreFetch = vi.fn()
    const env = { FRONT_END_URL: 'https://reader.example.test', CORE: { fetch: coreFetch } } as unknown as Env
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    try {
      const response = await edge.fetch(new Request('https://api.example.test/rum/article-navigation', {
        method: 'POST',
        headers: { Origin: env.FRONT_END_URL },
        body: JSON.stringify({
          version: 1, build: 'fixture', html_cache: 'hit', device: 'desktop', browser: 'chromium',
          cohort: 'other', ttfb_ms: 300, lcp_ms: null, candidate: null, phases: null
        })
      }), env, {} as ExecutionContext)
      expect(response.status).toBe(204)
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(env.FRONT_END_URL)
      expect(coreFetch).not.toHaveBeenCalled()
      expect(info).toHaveBeenCalledWith(expect.objectContaining({ event: 'article.cache_rum', html_cache: 'hit' }))
    } finally {
      info.mockRestore()
    }
  })

  test('serves image proxy routes locally without invoking core', async () => {
    const coreFetch = vi.fn()
    const request = new Request('https://api-reader.slax.com/static/image?u=image&d=digest')
    const response = await edge.fetch(request, { CORE: { fetch: coreFetch } } as unknown as Env, {} as ExecutionContext)

    expect(mocks.handleImageProxy).toHaveBeenCalledOnce()
    expect(coreFetch).not.toHaveBeenCalled()
    expect(await response.text()).toBe('image')
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=2592000, immutable')
  })

  test.each(AI_ROUTES)('routes %s requests to the AI worker', async pathname => {
    const aiFetch = vi.fn().mockResolvedValue(new Response('ai'))
    const coreFetch = vi.fn()
    const request = new Request(`https://api-reader.slax.com${pathname}`, {
      method: 'POST',
      headers: { 'X-API-Key': 'test' }
    })

    const response = await edge.fetch(request, { AIGC: { fetch: aiFetch }, CORE: { fetch: coreFetch } } as unknown as Env, {} as ExecutionContext)

    expect(aiFetch).toHaveBeenCalledOnce()
    expect(coreFetch).not.toHaveBeenCalled()
    expect(await response.text()).toBe('ai')
  })

  test('routes non-AI requests to the core worker', async () => {
    const aiFetch = vi.fn()
    const coreFetch = vi.fn().mockResolvedValue(new Response('core'))
    const request = new Request('https://api-reader.slax.com/v1/bookmark/list', {
      headers: { 'X-API-Key': 'test' }
    })

    const response = await edge.fetch(request, { AIGC: { fetch: aiFetch }, CORE: { fetch: coreFetch } } as unknown as Env, {} as ExecutionContext)

    expect(coreFetch).toHaveBeenCalledOnce()
    expect(aiFetch).not.toHaveBeenCalled()
    expect(await response.text()).toBe('core')
  })

  describe('task refresh forwarding to the AI Worker', () => {
    const SECRET = 'temporary-task-secret-edge'
    const tasks = [
      ['/v1/bookmark/vector/refresh', { user_id: 7, bookmark_id: 12 }],
      ['/v1/bookmark/preference/refresh', { user_id: 7 }],
      ['/v1/collection/vector/refresh', { collection_id: 30 }],
      ['/v1/collection/preference/refresh', { user_id: 7 }],
      ['/v1/recommendations/morning-topics/build', {}],
      ['/v1/recommendations/morning-topics/match', { user_id: 7, topics: [], delivered: [] }]
    ] as const

    const buildEnv = (aiFetch: (request: Request) => Promise<Response>) =>
      ({
        JWT_SECRET_TEXT: 'test-secret-32-bytes-minimum-long-string',
        JWT_ALGORITHMS: 'HS256',
        JWT_ISSUER: 'test',
        JWT_EXPIRES: '3600',
        HASH_IDS_SALT: 'test',
        EDGE_SHARED_SECRET: 'shared',
        AIGC: { fetch: aiFetch } as never,
        CORE: { fetch: vi.fn() } as never
      }) as unknown as Env

    const requestFor = (pathname: string, body: unknown, headers: Record<string, string>) =>
      new Request(`https://api-reader.slax.com${pathname}`, { method: 'POST', headers, body: JSON.stringify(body) })

    test.each(tasks)('%s forwards the custom header anonymously without a user identity', async (pathname, body) => {
      const coreFetch = vi.fn().mockResolvedValue(Response.json({ code: 200, data: { state: 'written' } }))
      const response = await edge.fetch(requestFor(pathname, body, { 'X-Vector-Refresh-Secret': SECRET }), buildEnv(coreFetch), {} as ExecutionContext)
      expect(response.status).toBe(200)
      expect(coreFetch).toHaveBeenCalledOnce()
      const forwarded = coreFetch.mock.calls[0][0] as Request
      expect(forwarded.headers.get('X-Vector-Refresh-Secret')).toBe(SECRET)
      expect(forwarded.headers.has('Authorization')).toBe(false)
      expect(forwarded.headers.has(EDGE_IDENTITY_HEADER)).toBe(false)
      expect(await forwarded.json()).toEqual(body)
    })

    test.each(tasks)('%s is not gated at Edge: any or missing header is forwarded to AI', async (pathname, body) => {
      for (const header of [undefined, '', 'wrong-task-secret']) {
        const coreFetch = vi.fn().mockResolvedValue(Response.json({ code: 200, data: { state: 'written' } }))
        const headers = header === undefined ? {} : { 'X-Vector-Refresh-Secret': header }
        const response = await edge.fetch(requestFor(pathname, body, headers), buildEnv(coreFetch), {} as ExecutionContext)
        expect(response.status).toBe(200)
        expect(coreFetch).toHaveBeenCalledOnce()
        expect((coreFetch.mock.calls[0][0] as Request).headers.get('X-Vector-Refresh-Secret')).toBe(header ?? null)
      }
    })

    test('a valid Reader JWT is forwarded in user mode and keeps the custom header', async () => {
      const coreFetch = vi.fn().mockResolvedValue(Response.json({ code: 200, data: { state: 'written' } }))
      const env = buildEnv(coreFetch)
      const token = await new Auth(env).sign({ id: String(new Hashid(env).encodeId(7)), email: 'reader@example.com', lang: 'en' })
      const response = await edge.fetch(requestFor(tasks[0][0], tasks[0][1], { Authorization: `Bearer ${token}`, 'X-Vector-Refresh-Secret': SECRET }), env, {} as ExecutionContext)
      expect(response.status).toBe(200)
      const forwarded = coreFetch.mock.calls[0][0] as Request
      expect(forwarded.headers.has('Authorization')).toBe(false)
      expect(forwarded.headers.has(EDGE_IDENTITY_HEADER)).toBe(true)
      expect(forwarded.headers.get('X-Vector-Refresh-Secret')).toBe(SECRET)
    })

    test('a trailing-slash task path stays whitelisted and forwards the header', async () => {
      const coreFetch = vi.fn().mockResolvedValue(Response.json({ code: 400, data: 'ERROR_PARAM' }))
      const response = await edge.fetch(requestFor(`${tasks[0][0]}/`, tasks[0][1], { 'X-Vector-Refresh-Secret': SECRET }), buildEnv(coreFetch), {} as ExecutionContext)
      expect(response.status).toBe(200)
      expect(coreFetch).toHaveBeenCalledOnce()
      expect((coreFetch.mock.calls[0][0] as Request).headers.get('X-Vector-Refresh-Secret')).toBe(SECRET)
    })

    test('an API key is forwarded as apikey with the header retained', async () => {
      const coreFetch = vi.fn().mockResolvedValue(Response.json({ code: 403 }))
      const response = await edge.fetch(
        requestFor(tasks[0][0], tasks[0][1], { 'X-API-Key': 'reader-api-key', 'X-Vector-Refresh-Secret': SECRET }),
        buildEnv(coreFetch),
        {} as ExecutionContext
      )
      expect(response.status).toBe(200)
      expect(coreFetch).toHaveBeenCalledOnce()
      const forwarded = coreFetch.mock.calls[0][0] as Request
      expect(forwarded.headers.get('X-API-Key')).toBe('reader-api-key')
      expect(forwarded.headers.get('X-Vector-Refresh-Secret')).toBe(SECRET)
    })

    test('the custom header does not make an unrelated route anonymous', async () => {
      const coreFetch = vi.fn()
      const response = await edge.fetch(
        new Request('https://api-reader.slax.com/v1/bookmark/list', { headers: { 'X-Vector-Refresh-Secret': SECRET } }),
        buildEnv(coreFetch),
        {} as ExecutionContext
      )
      expect(response.status).toBe(401)
      expect(coreFetch).not.toHaveBeenCalled()
    })
  })

  test('propagates the Cloudflare ray id to core', async () => {
    const coreFetch = vi.fn().mockResolvedValue(new Response('core'))
    const request = new Request('https://api-reader.slax.com/v1/bookmark/list', {
      headers: {
        'CF-Ray': 'a2c792e19ce1fd0b-SIN',
        'X-API-Key': 'test',
        'X-Slax-Ray-Id': 'client-value'
      }
    })

    const response = await edge.fetch(request, { CORE: { fetch: coreFetch } } as unknown as Env, {} as ExecutionContext)
    const forwarded = coreFetch.mock.calls[0][0] as Request

    expect(forwarded.headers.get('X-Slax-Ray-Id')).toBe('a2c792e19ce1fd0b-SIN')
    expect(await response.text()).toBe('core')
  })
})

describe('AI route matching', () => {
  test.each(['/v1/search', '/v1/search/', '/v1/search//', '/v1/bookmark/vector/refresh/'])('%s belongs to AI like the generated router', pathname => {
    expect(isAiRoute(pathname)).toBe(true)
  })
  test.each(['/v1/searchx', '/v1//search', '/v1/search/extra', '/V1/search', '/v1/bookmark/list'])('%s belongs to Core', pathname => {
    expect(isAiRoute(pathname)).toBe(false)
  })
})
