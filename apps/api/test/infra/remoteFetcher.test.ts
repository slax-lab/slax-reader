import { afterEach, describe, expect, test, vi } from 'vitest'
import { decodeHtmlBody, SlaxFetch } from '@/infra/external/remoteFetcher'

afterEach(() => vi.restoreAllMocks())

test('Zyte still decodes Base64 URL response bodies', async () => {
  const html = '<html><title>中文</title><body>😀</body></html>'
  const encoded = Buffer.from(html).toString('base64url')
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ statusCode: 200, url: 'https://example.com/article', httpResponseBody: encoded }))

  const result = await new SlaxFetch({ ZYTE_API_KEY: 'test-key' } as Env).zyte('https://example.com/article')

  expect(result).toEqual({ content: html, url: 'https://example.com/article', title: '' })
})

describe('decodeHtmlBody', () => {
  test('按 meta charset 使用 GB2312/GBK 解码旧页面', () => {
    const prefix = new TextEncoder().encode('<html><head><meta http-equiv="content-type" content="text/html; charset=gb2312"><title>')
    const title = new Uint8Array([0xb1, 0xbb, 0xca, 0xd5, 0xc8, 0xdd, 0xd5, 0xdf, 0xcb, 0xef, 0xd6, 0xbe, 0xb8, 0xd5, 0xd6, 0xae, 0xcb, 0xc0])
    const suffix = new TextEncoder().encode('</title></head></html>')
    const bytes = new Uint8Array(prefix.length + title.length + suffix.length)
    bytes.set(prefix)
    bytes.set(title, prefix.length)
    bytes.set(suffix, prefix.length + title.length)

    expect(decodeHtmlBody(bytes.buffer)).toContain('<title>被收容者孙志刚之死</title>')
  })

  test('未声明 charset 时继续使用 UTF-8', () => {
    const html = '<html><head><title>中文标题</title></head></html>'

    expect(decodeHtmlBody(new TextEncoder().encode(html).buffer)).toBe(html)
  })
})

describe('SlaxFetch.screenshot', () => {
  const setup = (browser: Response, html: string | null = '<p>body</p>') => {
    const put = vi.fn().mockResolvedValue(undefined)
    const get = vi.fn().mockResolvedValue(html === null ? null : { text: async () => html })
    const fetch = vi.fn().mockResolvedValue(browser)
    const env = { OSS: { get, put }, SlaxBrowser: { fetch } } as unknown as Env
    return { env, get, put, fetch }
  }

  test('renders stored HTML in the Browser Worker and stores the JPEG under screenshot/', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff])
    const h = setup(new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } }))
    await expect(new SlaxFetch(h.env).screenshot('html/body/abc.html')).resolves.toBe('screenshot/body/abc.jpg')
    expect(h.get).toHaveBeenCalledWith('html/body/abc.html')
    const [url, init] = h.fetch.mock.calls[0]
    expect(new URL(url).pathname).toBe('/screenshot')
    expect(init).toMatchObject({ method: 'POST', body: '<p>body</p>' })
    const [key, body, options] = h.put.mock.calls[0]
    expect(key).toBe('screenshot/body/abc.jpg')
    expect(new Uint8Array(body)).toEqual(jpeg)
    expect(options).toEqual({ httpMetadata: { contentType: 'image/jpeg' } })
  })

  test('fails without calling the browser when the HTML is missing', async () => {
    const h = setup(new Response(''), null)
    await expect(new SlaxFetch(h.env).screenshot('html/body/abc.html')).rejects.toThrow('HTML not found in R2')
    expect(h.fetch).not.toHaveBeenCalled()
    expect(h.put).not.toHaveBeenCalled()
  })

  test('stores nothing when the Browser Worker fails', async () => {
    const h = setup(new Response('down', { status: 500 }))
    await expect(new SlaxFetch(h.env).screenshot('html/body/abc.html')).rejects.toThrow('Screenshot Browser Error: 500')
    expect(h.put).not.toHaveBeenCalled()
  })
})
