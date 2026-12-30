// @vitest-environment happy-dom
import readCollection from '../../../server/api/collection/[code].get'
import readArticle from '../../../server/api/collection/[code]/[uuid].get'
import { createEvent, defineEventHandler } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('#app/nuxt', async original => ({
  ...(await original<Record<string, unknown>>()),
  useRuntimeConfig: () => ({ public: { COOKIE_TOKEN_NAME: 'token' } })
}))
vi.mock('../../../server/utils/webArticleBody', () => ({ projectWebArticleBody: async (body: string) => 'projected ' + body }))
vi.mock('../../../server/utils/serverTiming', () => ({ isServerTimingEnabled: () => false }))

const backend = vi.fn()
const storage = vi.fn()
const metadata = { type: 'article', role: 'visitor', bookmark_uuid: 'id-11', content_key: 'article.html' }
const articles = Array.from({ length: 12 }, (_, i) => ({ bookmark_uuid: 'id-' + (i + 1) }))

function request(headers: Record<string, string> = {}, url = '/') {
  const event = createEvent({ headers, url } as never, { setHeader: vi.fn(), getHeader: vi.fn() } as never)
  event.context.params = { code: 'book', uuid: 'id-11' }
  event.context.cloudflare = { env: { BACKEND: { fetch: backend }, OSS: { get: storage } } }
  return event
}

beforeEach(() => {
  backend.mockReset()
  storage.mockReset().mockResolvedValue({ text: async () => 'body' })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('public collection reader', () => {
  it('opens the complete directory without fetching article metadata or storage', async () => {
    const collection = { status: 1, articles }
    backend.mockResolvedValueOnce(Response.json(collection))
    const event = request({}, '/api/collection/book?reader=1')
    event.context.params = { code: 'book' }
    expect(await readCollection(event)).toEqual(collection)
    expect(backend).toHaveBeenCalledTimes(1)
    expect(backend.mock.calls[0]?.[0]).toContain('collect_code=book&reader=1')
    expect(event.node.res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store')
    expect(storage).not.toHaveBeenCalled()
  })

  it('rejects a closed directory even for the owner', async () => {
    backend.mockResolvedValueOnce(Response.json({ status: 0, is_owner: true, articles }))
    await expect(readCollection(request({ cookie: 'token=fixture' }, '/api/collection/book?reader=1'))).rejects.toMatchObject({ statusCode: 404 })
    expect(storage).not.toHaveBeenCalled()
  })

  it('keeps the legacy list paginated without reader mode', async () => {
    const page = { status: 1, list: articles.slice(10) }
    backend.mockResolvedValueOnce(Response.json(page))
    expect(await readCollection(request({}, '/api/collection/book?page=2'))).toEqual(page)
    expect(backend.mock.calls[0]?.[0]).toContain('collect_code=book&page=2')
  })

  it('keeps the three legacy list paths and adds only the unprefixed public entry to the sitemap', async () => {
    vi.stubGlobal('defineSitemapEventHandler', defineEventHandler)
    const { default: sitemap } = await import('../../../server/api/__sitemap__/collections')
    backend.mockResolvedValueOnce(Response.json({ collections: [
      { code: 'book', reader_uuid: 'id-11', lastmod: '2026-12-27T08:00:00Z' },
      { code: 'empty' }
    ] }))
    const entries = await sitemap(request())
    expect(entries.map(entry => typeof entry === 'string' ? entry : entry.loc)).toEqual([
      '/c/book', '/en/c/book', '/zh/c/book', '/cp/book/id-11', '/c/empty', '/en/c/empty', '/zh/c/empty'
    ])
    expect(entries[0]).toHaveProperty('lastmod', '2026-12-27T08:00:00Z')
    expect(entries[3]).not.toHaveProperty('lastmod')
  })

  it.each(['guest', 'owner', 'subscriber'])('reads beyond the legacy first page as a %s', async viewer => {
    backend.mockResolvedValueOnce(Response.json({ status: 1, articles, is_owner: viewer === 'owner' }))
      .mockResolvedValueOnce(Response.json(metadata))
    const result = await readArticle(request(viewer === 'guest' ? {} : { cookie: 'token=fixture', authorization: 'Bearer unrelated' }))
    expect(backend.mock.calls[0]?.[0]).toContain('collect_code=book&reader=1')
    expect(backend.mock.calls[1]?.[1].headers.Authorization).toBe(viewer === 'subscriber' ? 'Bearer fixture' : undefined)
    expect(storage).toHaveBeenCalledWith('article.html')
    expect(result.article).toEqual({ bookmark_uuid: 'id-11', role: 'visitor', type: 'article', content: 'projected body' })
  })

  it.each([{ status: 0, articles }, { status: 1, articles: [] }, { status: 1, articles: articles.slice(0, 10) }])('rejects closed, empty or mismatched membership before reading the article', async directory => {
    backend.mockResolvedValueOnce(Response.json({ ...directory, is_owner: true }))
    await expect(readArticle(request())).rejects.toMatchObject({ statusCode: 404 })
    expect(backend).toHaveBeenCalledTimes(1)
    expect(storage).not.toHaveBeenCalled()
  })

  it.each([{ role: 'owner' }, { bookmark_uuid: 'other' }, { type: 'pdf' }])('rejects unexpected metadata %j before reading storage', async patch => {
    backend.mockResolvedValueOnce(Response.json({ status: 1, articles })).mockResolvedValueOnce(Response.json({ ...metadata, ...patch }))
    await expect(readArticle(request())).rejects.toMatchObject({ statusCode: 404 })
    expect(storage).not.toHaveBeenCalled()
  })

  it.each([[404,404],[503,502]])('propagates an unavailable directory (%i)', async (status, expected) => {
    backend.mockResolvedValueOnce(new Response(null, { status }))
    await expect(readArticle(request())).rejects.toMatchObject({ statusCode: expected })
    expect(storage).not.toHaveBeenCalled()
  })

  it('distinguishes missing documents from temporary storage failures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    storage.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'))
    for (const statusCode of [404, 502]) {
      backend.mockResolvedValueOnce(Response.json({ status: 1, articles })).mockResolvedValueOnce(Response.json(metadata))
      await expect(readArticle(request())).rejects.toMatchObject({ statusCode })
    }
  })
})
