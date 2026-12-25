// @vitest-environment happy-dom
import { loadContent } from '../../../server/utils/loadContent'

import * as h3 from 'h3'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('#app/nuxt', async original => ({
  ...(await original<Record<string, unknown>>()),
  useRuntimeConfig: () => ({ public: { COOKIE_TOKEN_NAME: 'token' } })
}))
vi.mock('../../../server/utils/serverTiming', () => ({
  isServerTimingEnabled: () => false
}))
const bucket = { head: vi.fn(), get: vi.fn() }
const fetchMetadata = vi.fn()
let handler: ReturnType<typeof h3.toPlainHandler>
beforeAll(async () => {
  Object.assign(globalThis, { defineEventHandler: h3.defineEventHandler, createError: h3.createError, getCookie: h3.getCookie, getHeader: h3.getHeader, useRuntimeConfig: () => ({ public: { COOKIE_TOKEN_NAME: 'token' } }) })
  const route = await import('../../../server/api/content/[uuid]/pdf')
  const app = h3.createApp()
  app.use(route.default)
  handler = h3.toPlainHandler(app)
})
beforeEach(() => {
  vi.clearAllMocks()
  fetchMetadata.mockImplementation(async () => new Response(JSON.stringify({ content_key: 'pdf/body/saved.pdf' })))
  bucket.head.mockResolvedValue({
    size: 10,
    customMetadata: { filename: 'saved.pdf' }
  })
  bucket.get.mockResolvedValue({
    body: new Response('%PDF-test!').body,
    text: vi.fn()
  })
})
const context = () => ({
  params: { uuid: 'saved' },
  cloudflare: { env: { OSS: bucket, BACKEND: { fetch: fetchMetadata } } }
})
const call = (method = 'GET', range?: string) =>
  handler({
    method,
    path: '/',
    headers: { cookie: 'token=fixture', ...(range ? { range } : {}) },
    context: context()
  })
describe('same-origin PDF delivery', () => {
  it.each([401, 403, 404, 416])('passes through backend status %s and headers', async status => {
    fetchMetadata.mockResolvedValue(new Response(null, {
      status, headers: { 'Cache-Control': 'private, no-store', 'Content-Range': 'bytes */10' }
    }))
    const response = await call()
    expect(response.status).toBe(status)
    expect(new Headers(response.headers as never).get('content-range')).toBe('bytes */10')
    expect(bucket.head).not.toHaveBeenCalled()
    expect(bucket.get).not.toHaveBeenCalled()
    expect(fetchMetadata).toHaveBeenCalledWith('https://content.internal/content/pdf?uuid=saved', expect.objectContaining({ method: 'GET' }))
  })
  it('forwards the cookie token and range and streams the backend response', async () => {
    fetchMetadata.mockResolvedValue(new Response('%PDF', {
      status: 206,
      headers: { 'Content-Type': 'application/pdf', 'Content-Range': 'bytes 6-9/10', 'Cache-Control': 'private, no-store', ETag: '"' + 'a'.repeat(64) + '"' }
    }))
    const response = await call('GET', 'bytes=-4')
    expect(response.status).toBe(206)
    const [url, init] = fetchMetadata.mock.calls[0]!
    expect(url).toBe('https://content.internal/content/pdf?uuid=saved')
    expect(init.method).toBe('GET')
    const forwarded = new Headers(init.headers)
    expect(forwarded.get('authorization')).toBe('Bearer fixture')
    expect(forwarded.get('range')).toBe('bytes=-4')
    const headers = new Headers(response.headers as never)
    expect(headers.get('content-type')).toBe('application/pdf')
    expect(headers.get('content-range')).toBe('bytes 6-9/10')
    expect(headers.get('etag')).toBe('"' + 'a'.repeat(64) + '"')
    expect(headers.get('cache-control')).toBe('private, no-store')
    expect(bucket.head).not.toHaveBeenCalled()
    expect(bucket.get).not.toHaveBeenCalled()
  })
  it('forwards anonymous reads without adding authorization and encodes the document id', async () => {
    fetchMetadata.mockResolvedValue(new Response(null, { status: 403 }))
    const response = await handler({
      method: 'GET', path: '/', headers: {},
      context: { ...context(), params: { uuid: 'id /?' } }
    })
    expect(response.status).toBe(403)
    const [url, init] = fetchMetadata.mock.calls[0]!
    expect(url).toBe('https://content.internal/content/pdf?uuid=id%20%2F%3F')
    expect(new Headers(init.headers).has('authorization')).toBe(false)
    expect(new Headers(init.headers).has('range')).toBe(false)
    expect(bucket.head).not.toHaveBeenCalled()
    expect(bucket.get).not.toHaveBeenCalled()
  })
  it('prefers explicit authorization over a stale session cookie', async () => {
    fetchMetadata.mockResolvedValue(new Response(null, { status: 401 }))
    await handler({ method: 'GET', path: '/', headers: { authorization: 'Bearer explicit', cookie: 'token=old' }, context: context() })
    expect(new Headers(fetchMetadata.mock.calls[0]![1].headers).get('authorization')).toBe('Bearer explicit')
  })
  it('forwards HEAD without reading storage', async () => {
    fetchMetadata.mockResolvedValue(new Response(null, { status: 200, headers: { 'Content-Length': '10' } }))
    const response = await call('HEAD')
    expect(response.status).toBe(200)
    expect(fetchMetadata).toHaveBeenCalledWith('https://content.internal/content/pdf?uuid=saved', expect.objectContaining({ method: 'HEAD' }))
    expect(bucket.get).not.toHaveBeenCalled()
  })
})
describe('SSR PDF content', () => {
  it('uses the authorized stored content key even when an older conventional object exists', async () => {
    fetchMetadata.mockResolvedValue(new Response(JSON.stringify({ content_key: 'snapshots/saved/revision/body.html' })))
    bucket.get.mockImplementation(async (key: string) => ({
      text: async () => (key.startsWith('snapshots/') ? 'Current private body' : 'Old body')
    }))
    const event = h3.createEvent({ headers: {} } as never, { setHeader: vi.fn(), getHeader: vi.fn() } as never)
    event.context = context()
    expect((await loadContent(event, 'saved')).body).toBe('Current private body')
  })
  it('returns metadata with no HTML body and never reads PDF bytes through text()', async () => {
    bucket.get.mockResolvedValue(null)
    const event = h3.createEvent({ headers: {} } as never, { setHeader: vi.fn(), getHeader: vi.fn() } as never)
    event.context = context()
    const result = await loadContent(event, 'saved')
    expect(result).toEqual({
      metadata: { content_key: 'pdf/body/saved.pdf' },
      body: null
    })
    expect(bucket.get).not.toHaveBeenCalled()
  })
})
