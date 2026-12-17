// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const COOKIE_TOKEN_NAME = 'token'
const API = 'https://api.reader.test/'
let slaxEnv = 'beta'
const runtimeConfig = () => ({ public: { COOKIE_TOKEN_NAME, DWEB_API_BASE_URL: API, slaxEnv } })

vi.mock('#app/nuxt', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRuntimeConfig: runtimeConfig
}))

const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>()

type PlainResponse = { status: number; headers: Record<string, string | string[]>; body?: unknown }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let handler: (request: any) => Promise<PlainResponse>

beforeAll(async () => {
  const h3 = await import('h3')
  const g = globalThis as unknown as Record<string, unknown>
  g.defineEventHandler = h3.defineEventHandler
  g.useRuntimeConfig = runtimeConfig
  const mod = await import('../../../server/api/discovery.get')
  const app = h3.createApp()
  app.use('/api/discovery', mod.default)
  handler = h3.toPlainHandler(app) as unknown as typeof handler
})

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

const api = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const page = (signedIn: boolean) => ({ signed_in: signedIn, personalized: false, generated_at: '', collections: [], articles: [] })

const call = (cookie?: string) => handler({ method: 'GET', path: '/api/discovery', headers: cookie ? { cookie } : {} })
const headerOf = (response: PlainResponse, name: string) => new Headers(response.headers as unknown as HeadersInit).get(name) ?? undefined
const bodyOf = (response: PlainResponse) => JSON.parse(typeof response.body === 'string' ? response.body : new TextDecoder().decode(response.body as Uint8Array))

describe('/api/discovery', () => {
  it('loads the anonymous page from the public API without an Authorization header', async () => {
    fetchMock.mockResolvedValue(api({ code: 200, data: page(false) }))
    const response = await call()
    expect(response.status).toBe(200)
    expect(bodyOf(response)).toEqual(page(false))
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://api.reader.test/v1/recommendations/discovery', { headers: {} })
  })

  it('forwards the session token for personal ranking', async () => {
    fetchMock.mockResolvedValue(api({ code: 200, data: page(true) }))
    await call(`${COOKIE_TOKEN_NAME}=abc`)
    expect(fetchMock.mock.calls[0]![1]).toEqual({ headers: { Authorization: 'Bearer abc' } })
  })

  it.each([
    ['an HTTP 401', api({ code: 401, data: 'UNAUTHORIZED' }, 401)],
    ['a 401 response code', api({ code: 401, data: 'UNAUTHORIZED' }, 200)]
  ])('retries anonymously when the session is rejected with %s', async (_label, rejectedResponse) => {
    fetchMock.mockResolvedValueOnce(rejectedResponse).mockResolvedValueOnce(api({ code: 200, data: page(false) }))
    const response = await call(`${COOKIE_TOKEN_NAME}=expired`)
    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]![1]).toEqual({ headers: {} })
  })

  it('passes the API stage timings on outside production', async () => {
    const timing = 'discovery_pool;dur=12.0, discovery_total;dur=30.0'
    fetchMock.mockResolvedValue(api({ code: 200, data: page(false) }, 200, { 'Server-Timing': timing }))
    expect(headerOf(await call(), 'server-timing')).toBe(timing)
    slaxEnv = 'production'
    try {
      fetchMock.mockResolvedValue(api({ code: 200, data: page(false) }, 200, { 'Server-Timing': timing }))
      expect(headerOf(await call(), 'server-timing')).toBeUndefined()
    } finally {
      slaxEnv = 'beta'
    }
  })

  it('reports an upstream failure as 502', async () => {
    fetchMock.mockResolvedValue(api({ code: 500, data: 'SERVER_ERROR' }, 500))
    expect((await call()).status).toBe(502)
  })
})
