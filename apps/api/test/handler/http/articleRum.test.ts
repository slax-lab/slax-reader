import { ARTICLE_RUM_PATH } from '@slax-reader/contracts/article-rum'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { handleArticleRum } from '@/handler/http/articleRum'

const frontend = 'https://reader.example.test'
const api = 'https://api.example.test'
const sample = {
  version: 1,
  build: 'test-build',
  html_cache: 'hit',
  device: 'mobile',
  browser: 'chromium',
  cohort: 'paragraph',
  ttfb_ms: 300,
  lcp_ms: 1400,
  candidate: 'image',
  phases: { discovery_ms: 100, download_ms: 700, render_ms: 300 }
}

const request = (body: string, headers = {}) => new Request(api + ARTICLE_RUM_PATH, {
  method: 'POST',
  body,
  headers: { Origin: frontend, 'Content-Type': 'text/plain;charset=UTF-8', ...headers }
})

afterEach(() => vi.restoreAllMocks())

describe('article rum intake', () => {
  test('writes an allowlisted flat event without request metadata', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const res = await handleArticleRum(request(JSON.stringify(sample), { 'User-Agent': 'raw', 'CF-Ray': 'example' }), frontend)
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe(frontend)
    expect(res.headers.get('access-control-allow-credentials')).toBeNull()
    expect(res.headers.get('cache-control')).toBe('no-store')
    const { phases, ...fields } = sample
    expect(info.mock.calls).toEqual([[{ event: 'article.cache_rum', ...fields, ...phases, region: 'unknown' }]])
  })

  test('records a valid TTFB-only observation', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const res = await handleArticleRum(request(JSON.stringify({ ...sample, lcp_ms: null, candidate: null, phases: null })), frontend)
    expect(res.status).toBe(204)
    expect(info.mock.calls[0]?.[0]).toMatchObject({ ttfb_ms: 300, lcp_ms: null, candidate: null })
    expect(info.mock.calls[0]?.[0]).not.toHaveProperty('render_ms')
  })

  test.each([
    { ...sample, device_id: 'should-not-be-stored' },
    { ...sample, html_cache: 'cdn-hit' },
    { ...sample, ttfb_ms: -1 },
    { ...sample, phases: { discovery_ms: 700, download_ms: 800, render_ms: 900 } },
    { ...sample, phases: { ...sample.phases, url: 'private' } },
    { ...sample, candidate: 'text' }
  ])('rejects invalid event at the boundary', async invalid => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect((await handleArticleRum(request(JSON.stringify(invalid)), frontend)).status).toBe(400)
    expect(info).not.toHaveBeenCalled()
  })

  test('rejects unrelated origins, credentials and oversized streamed bodies', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect((await handleArticleRum(request('x', { Origin: 'https://other.example.test' }), frontend)).status).toBe(403)
    expect((await handleArticleRum(request('x', { Cookie: 'token=example' }), frontend)).status).toBe(400)
    expect((await handleArticleRum(request('x'.repeat(1025)), frontend)).status).toBe(400)
    expect((await handleArticleRum(request('x', { 'Content-Length': '1025' }), frontend)).status).toBe(413)
    expect(info).not.toHaveBeenCalled()
  })
})
