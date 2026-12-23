import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ContextManager } from '@/utils/context'

vi.mock('@/utils/strings', () => ({
  hashMD5: vi.fn(),
  hashSHA256: vi.fn()
}))

import { hashMD5, hashSHA256 } from '@/utils/strings'
import { handleImageProxy } from '@/handler/http/imageProxy'

beforeEach(() => {
  vi.mocked(hashMD5).mockResolvedValue('valid-digest')
  vi.mocked(hashSHA256).mockResolvedValue('image-hash')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('RSS image cache', () => {
  const request = () => new Request('https://api.example/static/image?' + new URLSearchParams({ u: 'https%3A%2F%2Fexample.com%2Fimage', r: '', m: 'rss', d: 'valid-digest' }))
  test.each(['video/mp4', 'image/svg+xml', 'text/html'])('rejects %s without redirecting to the origin', async mime => {
    const { ctx, put } = mediaContext()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('data', { headers: { 'Content-Type': mime } }))
    const response = await handleImageProxy(ctx, request())
    expect(response.status).toBe(415)
    expect(response.headers.has('Location')).toBe(false)
    expect(put).not.toHaveBeenCalled()
    expect(hashMD5).toHaveBeenCalledWith('https%3A%2F%2Fexample.com%2Fimagesaltrss')
  })
  test('upstream failure cannot fall back to an unproxied image', async () => {
    const { ctx, put } = mediaContext()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 403 }))
    const response = await handleImageProxy(ctx, request())
    expect(response.status).toBe(502)
    expect(response.headers.has('Location')).toBe(false)
    expect(put).not.toHaveBeenCalled()
  })
  test('reuses storage separately from the legacy large-image cache', async () => {
    const { ctx, get, put } = mediaContext()
    get.mockResolvedValue({ size: 8, body: new Response('an-image').body, httpMetadata: { contentType: 'image/png' } })
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const response = await handleImageProxy(ctx, request())
    expect(get).toHaveBeenCalledWith('rss-image/image-hash')
    expect(await response.text()).toBe('an-image')
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
  })
  test('oversized image does not redirect or cache', async () => {
    const { ctx, put } = mediaContext()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new Uint8Array(3 * 1024 * 1024 + 1), { headers: { 'Content-Type': 'image/png' } }))
    const response = await handleImageProxy(ctx, request())
    expect([413, 502]).toContain(response.status)
    expect(response.headers.has('Location')).toBe(false)
    expect(put).not.toHaveBeenCalled()
  })
})

describe('edge image proxy', () => {
  test.each(['', 'rss'])('fills the signed edge cache after a valid R2 image hit (%s)', async mode => {
    const { ctx, get, put, match, cachePut, waitUntil } = mediaContext()
    get.mockImplementation(async () => ({ size: 8, body: new Response('r2-image').body, httpMetadata: { contentType: 'image/webp' } }))
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const query = new URLSearchParams({ u: 'https%3A%2F%2Fimage.example%2Fcover.webp', r: '', d: 'valid-digest', ...(mode ? { m: mode } : {}) })
    const request = () => new Request(`https://api.example/static/image?${query}`)
    const first = await handleImageProxy(ctx, request())
    expect(await first.text()).toBe('r2-image')
    expect(cachePut).toHaveBeenCalledOnce()
    const [key, cached] = cachePut.mock.calls[0]
    expect(key.url).toBe(request().url)
    expect(cached.headers.get('Content-Type')).toBe('image/webp')
    expect(cached.headers.get('Cache-Control')).toBe(first.headers.get('Cache-Control'))
    expect(waitUntil).toHaveBeenCalledWith(expect.any(Promise))
    match.mockImplementation(async () => cached.clone())
    expect(await (await handleImageProxy(ctx, request())).text()).toBe('r2-image')
    expect(get).toHaveBeenCalledOnce()
    expect(put).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test.each([
    { digest: 'invalid', referer: '' },
    { digest: 'valid-digest', referer: 'https://reader.slax.com.attacker.example/' },
    { digest: 'valid-digest', referer: 'https://reader.slax.com@attacker.example/' }
  ])('rejects invalid authorization before cache, storage or network access: %o', async ({ digest, referer }) => {
    const get = vi.fn().mockResolvedValue(null)
    const put = vi.fn()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const ctx = new ContextManager({ waitUntil: vi.fn() } as never, { OSS: { get, put }, IMAGER_CHECK_DIGST_SALT: 'salt' } as unknown as Env)
    const query = new URLSearchParams({ u: 'https://attacker.example/image', r: '', d: digest })
    const response = await handleImageProxy(ctx, new Request(`https://api.example/static/image?${query}`, { headers: { Referer: referer } }))
    expect(response.status).toBe(403)
    expect(get).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  test.each(['text/html', 'image/svg+xml'])('rejects active upstream content %s without storing it', async contentType => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<script>alert(1)</script>', { headers: { 'Content-Type': contentType } }))
    const put = vi.fn()
    const ctx = new ContextManager({ waitUntil: vi.fn() } as never, { OSS: { get: vi.fn().mockResolvedValue(null), put }, IMAGER_CHECK_DIGST_SALT: 'salt' } as unknown as Env)
    const query = new URLSearchParams({ u: 'https://attacker.example/image', r: '', d: 'valid-digest' })
    const response = await handleImageProxy(ctx, new Request(`https://api.example/static/image?${query}`))
    expect(response.status).toBe(415)
    expect(put).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  test('returns an existing R2 image without fetching or rewriting it', async () => {
    const get = vi.fn().mockResolvedValue({
      body: new Response('r2-image').body,
      customMetadata: {},
      httpMetadata: { contentType: 'image/webp' }
    })
    const put = vi.fn()
    const waitUntil = vi.fn()
    const ctx = new ContextManager(
      { waitUntil } as unknown as ExecutionContext,
      {
        OSS: { get, put },
        IMAGER_CHECK_DIGST_SALT: 'salt',
        IMAGE_PREFIX: 'https://reader-img.slax.com/'
      } as unknown as Env
    )
    const query = new URLSearchParams({ u: 'https%3A%2F%2Fimage.example%2Fphoto.jpg', r: 'https://reader.slax.com', d: 'valid-digest' })

    const response = await handleImageProxy(ctx, new Request(`https://api-reader.slax.com/static/image?${query}`))

    expect(get).toHaveBeenCalledWith('image/image-hash')
    expect(put).not.toHaveBeenCalled()
    expect(waitUntil).not.toHaveBeenCalled()
    expect(response.headers.get('Content-Type')).toBe('image/webp')
    expect(await response.text()).toBe('r2-image')
  })
})

const mediaRequest = (headers: HeadersInit = {}, digest = 'valid-digest') => {
  const query = new URLSearchParams({ u: 'https%3A%2F%2Fmedia.example%2Fvideo.mp4', r: '', d: digest })
  return new Request(`https://api.example/static/image?${query}`, { headers })
}

const mediaContext = () => {
  const get = vi.fn().mockResolvedValue(null)
  const put = vi.fn().mockResolvedValue(undefined)
  const match = vi.fn().mockResolvedValue(undefined)
  const cachePut = vi.fn().mockResolvedValue(undefined)
  const waitUntil = vi.fn()
  vi.stubGlobal('caches', { default: { match, put: cachePut } })
  const ctx = new ContextManager({ waitUntil } as never, { OSS: { get, put }, IMAGER_CHECK_DIGST_SALT: 'salt' } as unknown as Env)
  return { ctx, get, put, match, cachePut, waitUntil }
}

describe('slow image timing', () => {
  const ray = 'abcdef1234567890-HKG'
  const requestHeaders = { 'CF-Ray': ray, 'x-slax-ray-id': 'deadbeef-TYO', Cookie: 'private', Authorization: 'Bearer private' }
  const png = { 'Content-Type': 'image/png' }
  let now = 0

  beforeEach(() => {
    now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.spyOn(console, 'info').mockImplementation(() => {})
  })

  test.each([499.9, 500])('compares unrounded duration at %s ms and preserves the nested cache key', async elapsed => {
    const { ctx, match, get, cachePut } = mediaContext()
    const prefix = 'https://api.example/static/image'
    ctx.env.PROXY_IMAGE_PREFIX = prefix
    const inner = mediaRequest().url
    const query = new URLSearchParams({ u: encodeURIComponent(inner), r: 'https://example.org/private', d: 'valid-digest' })
    const request = new Request(prefix + '?' + query, { headers: requestHeaders })
    match.mockImplementation(async () => {
      now += elapsed
      return new Response('cached', { headers: png })
    })

    const response = await handleImageProxy(ctx, request)
    expect(response.status).toBe(200)
    expect(response.headers.has('Server-Timing')).toBe(false)
    expect(response.bodyUsed).toBe(false)
    expect(await response.text()).toBe('cached')
    expect(match).toHaveBeenCalledOnce()
    expect(match.mock.calls[0][0].url).toBe(inner)
    expect(get).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
    const events = elapsed < 500 ? [] : [['image.timing', { ray_id: ray, source: 'cache', total_ms: 500, cache_match_ms: 500 }]]
    expect(vi.mocked(console.info).mock.calls).toStrictEqual(events)
  })

  test.each([true, false])('times only reached lookups when R2 supplies the image (cache available: %s)', async hasCache => {
    const { ctx, match, get, put, cachePut } = mediaContext()
    if (!hasCache) vi.stubGlobal('caches', undefined)
    match.mockImplementation(async () => {
      now += 25
    })
    get.mockImplementation(async () => {
      now += 550
      return { body: new Response('stored').body, httpMetadata: { contentType: 'image/png' } }
    })
    const request = mediaRequest(requestHeaders)
    const response = await handleImageProxy(ctx, request)
    expect(response.bodyUsed).toBe(false)
    expect(await response.text()).toBe('stored')
    expect(get).toHaveBeenCalledOnce()
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).toHaveBeenCalledTimes(hasCache ? 1 : 0)
    if (hasCache) expect(cachePut.mock.calls[0][0].url).toBe(request.url)
    expect(vi.mocked(console.info).mock.calls).toStrictEqual([
      ['image.timing', { ray_id: ray, source: 'r2', total_ms: hasCache ? 575 : 550, ...(hasCache ? { cache_match_ms: 25 } : {}), r2_get_ms: 550 }]
    ])
  })

  test('separates upstream headers and bounded body read after both misses', async () => {
    const { ctx, match, get, put, cachePut } = mediaContext()
    match.mockImplementation(async () => {
      now += 11
    })
    get.mockImplementation(async () => {
      now += 22
      return null
    })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      now += 133
      const body = new ReadableStream(
        {
          pull(controller) {
            now += 444
            controller.enqueue(new TextEncoder().encode('secret image'))
            controller.close()
          }
        },
        { highWaterMark: 0 }
      )
      return new Response(body, { headers: png })
    })
    const response = await handleImageProxy(ctx, mediaRequest(requestHeaders))
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('secret image')
    for (const operation of [match, get, fetchSpy, put, cachePut]) expect(operation).toHaveBeenCalledOnce()
    expect(vi.mocked(console.info).mock.calls).toStrictEqual([
      ['image.timing', { ray_id: ray, source: 'upstream', total_ms: 610, cache_match_ms: 11, r2_get_ms: 22, upstream_response_ms: 133, upstream_body_ms: 444 }]
    ])
  })

  test.each(['cache', 'r2'])('ignores slow videos served by %s', async source => {
    const { ctx, get, match } = mediaContext()
    match.mockImplementation(async () => {
      now += 501
      if (source === 'cache') return new Response('video', { headers: { 'Content-Type': 'video/mp4' } })
    })
    get.mockResolvedValue({ body: new Response('video').body, httpMetadata: { contentType: 'video/mp4' } })
    const response = await handleImageProxy(ctx, mediaRequest(requestHeaders))
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('video')
    expect(console.info).not.toHaveBeenCalled()
  })

  test.each([
    ['missing Ray', 200],
    ['invalid Ray', 200],
    ['RSS', 200],
    ['HEAD', 200],
    ['Range', 200],
    ['video', 200],
    ['invalid signature', 403],
    ['unsupported MIME', 415],
    ['fetch failure', 502],
    ['redirect', 302],
    ['partial image', 206]
  ] as const)('does not record %s', async (scenario, status) => {
    const { ctx } = mediaContext()
    const url = new URL(mediaRequest().url)
    if (scenario === 'RSS') url.searchParams.set('m', 'rss')
    if (scenario === 'invalid signature') url.searchParams.set('d', 'invalid')
    const headers = new Headers(requestHeaders)
    if (scenario === 'missing Ray') headers.delete('CF-Ray')
    if (scenario === 'invalid Ray') headers.set('CF-Ray', 'abcdef1234567890-HKG/private')
    if (scenario === 'Range') headers.set('Range', 'bytes=0-4')
    const request = new Request(url, { headers, method: scenario === 'HEAD' ? 'HEAD' : 'GET' })
    vi.mocked(hashMD5).mockImplementation(async () => {
      now += 600
      return 'valid-digest'
    })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      if (scenario === 'fetch failure') throw new Error('unavailable')
      if (scenario === 'redirect') return new Response(null, { status: 404 })
      const mime = scenario === 'video' ? 'video/mp4' : scenario === 'unsupported MIME' ? 'text/html' : 'image/png'
      return new Response('data', { headers: { 'Content-Type': mime }, status: scenario === 'partial image' ? 206 : 200 })
    })
    const response = await handleImageProxy(ctx, request)
    expect(response.status).toBe(status)
    await response.text()
    expect(console.info).not.toHaveBeenCalled()
  })
})

describe('historical nested image proxy', () => {
  const prefix = 'https://api.example/static/image'
  const original = 'https://images.example/photo.jpg?name=a%2Fb'
  const innerReferer = 'https://x.com/source'
  const outerReferer = 'https://x.com/bookmark'
  const signed = async (source: string, r: string, mode = '', encoded = encodeURIComponent(source)) => {
    const d = await hashMD5(encoded + r + 'salt' + mode)
    return new URL(prefix + '?' + new URLSearchParams({ u: encoded, r, d, ...(mode ? { m: mode } : {}) }))
  }
  beforeEach(async () => {
    const { createHash } = await import('node:crypto')
    vi.mocked(hashMD5).mockImplementation(async value => createHash('md5').update(value).digest('hex'))
  })

  test.each(['', 'rss'])('serves the signed inner image without fetching the proxy (%s)', async mode => {
    const { ctx, cachePut } = mediaContext()
    ctx.env.PROXY_IMAGE_PREFIX = prefix
    const inner = await signed(original, innerReferer, mode)
    const outer = await signed(inner.href, outerReferer, mode)
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) =>
      String(url) === original && new Headers(init?.headers).get('Referer') === innerReferer
        ? new Response('image bytes', { headers: { 'Content-Type': 'image/jpeg' } })
        : new Response(null, { status: 403 })
    )
    const response = await handleImageProxy(ctx, new Request(outer))
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('image/jpeg')
    expect(response.headers.has('Location')).toBe(false)
    expect(await response.text()).toBe('image bytes')
    expect(fetchSpy).toHaveBeenCalledOnce()
    expect(cachePut.mock.calls[0][0].url).toBe(inner.href)
  })

  test.each(['digest', 'origin', 'path', 'rss inside ordinary', 'ordinary inside rss', 'triple', 'missing referer', 'duplicate source', 'bad encoding'])('leaves unsupported %s on the original path', async shape => {
    const { ctx, match } = mediaContext()
    ctx.env.PROXY_IMAGE_PREFIX = prefix
    let inner = await signed(original, innerReferer, shape === 'rss inside ordinary' ? 'rss' : '')
    if (shape === 'digest') inner.searchParams.set('d', 'invalid')
    if (shape === 'origin') inner.hostname = 'another.example'
    if (shape === 'path') inner.pathname += '/other'
    if (shape === 'triple') inner = await signed(inner.href, innerReferer)
    if (shape === 'missing referer') inner.searchParams.delete('r')
    if (shape === 'duplicate source') inner.searchParams.append('u', inner.searchParams.get('u')!)
    if (shape === 'bad encoding') inner = await signed(original, innerReferer, '', '%')
    const outer = await signed(inner.href, outerReferer, shape === 'ordinary inside rss' ? 'rss' : '')
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 403 }))
    const response = await handleImageProxy(ctx, new Request(outer))
    expect(response.status).toBe(shape === 'ordinary inside rss' ? 502 : 302)
    expect(match.mock.calls[0][0].url).toBe(outer.href)
    expect(String(fetchSpy.mock.calls[0][0])).toBe(inner.href)
  })

  test.each(['signature', 'referer', 'mode'])('checks outer %s before a warm inner cache', async invalid => {
    const { ctx, match } = mediaContext()
    ctx.env.PROXY_IMAGE_PREFIX = prefix
    match.mockResolvedValue(new Response('cached image', { headers: { 'Content-Type': 'image/jpeg' } }))
    const outer = await signed((await signed(original, innerReferer)).href, outerReferer)
    if (invalid === 'signature') outer.searchParams.set('d', 'invalid')
    if (invalid === 'mode') outer.searchParams.set('m', 'unknown')
    const response = await handleImageProxy(ctx, new Request(outer, { headers: invalid === 'referer' ? { Referer: outerReferer } : {} }))
    expect(response.status).toBe(invalid === 'mode' ? 400 : 403)
    expect(match).not.toHaveBeenCalled()
  })
})

describe('signed media proxy', () => {
  test.each(['video/mp4', 'video/webm', 'video/ogg'])('streams %s without buffering or caching it', async mime => {
    const { ctx, put, cachePut } = mediaContext()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('video', { headers: { 'Content-Type': mime, 'Content-Length': '5', 'Accept-Ranges': 'bytes' } }))
    const response = await handleImageProxy(ctx, mediaRequest())
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe(mime)
    expect(response.headers.get('Content-Length')).toBe('5')
    expect(response.headers.get('Accept-Ranges')).toBe('bytes')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(response.headers.get('Content-Security-Policy')).toContain('sandbox')
    expect(await response.text()).toBe('video')
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })

  test.each(['bytes=0-4', 'bytes=5-', 'bytes=-5'])('forwards a signed single range %s and preserves 206 headers', async range => {
    const { ctx, get, put, match, cachePut } = mediaContext()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response('video', { status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Length': '5', 'Content-Range': 'bytes 0-4/10', 'Accept-Ranges': 'bytes' } })
      )
    const response = await handleImageProxy(ctx, mediaRequest({ Range: range, Cookie: 'private', Authorization: 'Bearer private' }))
    const headers = fetchSpy.mock.calls[0][1]!.headers as Headers
    expect(headers.get('Range')).toBe(range)
    expect(headers.get('Accept-Encoding')).toBe('identity')
    expect(headers.has('Cookie')).toBe(false)
    expect(headers.has('Authorization')).toBe(false)
    expect(response.status).toBe(206)
    expect(response.headers.get('Content-Range')).toBe('bytes 0-4/10')
    expect(response.headers.get('Content-Length')).toBe('5')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.text()).toBe('video')
    for (const fn of [get, put, match, cachePut]) expect(fn).not.toHaveBeenCalled()
  })

  test.each(['bytes=0-1,3-4', 'bytes=-', 'bytes=10-1', 'bytes=-0', 'bytes=9007199254740992-', 'items=0-1'])('rejects invalid or multipart ranges %s', async range => {
    const { ctx, get, match } = mediaContext()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    expect((await handleImageProxy(ctx, mediaRequest({ Range: range }))).status).toBe(400)
    for (const fn of [get, match, fetchSpy]) expect(fn).not.toHaveBeenCalled()
  })

  test.each(['', 'invalid'])('does not serve even populated caches without a valid signature (%s)', async digest => {
    const { ctx, get, match, put, cachePut } = mediaContext()
    match.mockResolvedValue(new Response('cached-video', { headers: { 'Content-Type': 'video/mp4' } }))
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    for (const headers of [{}, { Range: 'bytes=0-4' }]) {
      const response = await handleImageProxy(ctx, mediaRequest(headers, digest))
      expect(await response.text()).not.toBe('cached-video')
      expect(response.status).toBe(403)
    }
    for (const fn of [get, match, put, cachePut, fetchSpy]) expect(fn).not.toHaveBeenCalled()
  })

  test.each(['text/html', 'image/svg+xml', 'application/octet-stream', 'video/quicktime'])('rejects disallowed %s for range requests too', async mime => {
    const { ctx, put, cachePut } = mediaContext()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('active', { status: 206, headers: { 'Content-Type': mime } }))
    expect((await handleImageProxy(ctx, mediaRequest({ Range: 'bytes=0-4' }))).status).toBe(415)
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })

  test.each(['edge', 'r2'])('applies the MIME allowlist to old %s cache entries', async storage => {
    for (const mime of ['text/html', 'image/svg+xml', '']) {
      const { ctx, get, match, put, cachePut } = mediaContext()
      if (storage === 'edge') match.mockResolvedValue(new Response('active', { headers: { 'Content-Type': mime } }))
      else get.mockResolvedValue({ body: new Response('active').body, httpMetadata: { contentType: mime } })
      const fetchSpy = vi.spyOn(globalThis, 'fetch')
      expect((await handleImageProxy(ctx, mediaRequest())).status).toBe(415)
      for (const fn of [fetchSpy, put, cachePut]) expect(fn).not.toHaveBeenCalled()
    }
  })

  test.each(['edge', 'r2'])('allows existing %s video entries with safe response headers', async storage => {
    const { ctx, get, match } = mediaContext()
    if (storage === 'edge') match.mockResolvedValue(new Response('cached-video', { headers: { 'Content-Type': 'video/mp4' } }))
    else get.mockResolvedValue({ body: new Response('cached-video').body, httpMetadata: { contentType: 'video/mp4' } })
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const response = await handleImageProxy(ctx, mediaRequest())
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('video/mp4')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(await response.text()).toBe('cached-video')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test.each([undefined, '0', '1', '99999999'])('stores complete images using actual bytes rather than Content-Length %s', async length => {
    const { ctx, put, cachePut } = mediaContext()
    const headers = new Headers({ 'Content-Type': 'image/png' })
    if (length !== undefined) headers.set('Content-Length', length)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('image', { headers }))
    const response = await handleImageProxy(ctx, mediaRequest())
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Length')).toBe('5')
    expect(await response.text()).toBe('image')
    expect(put).toHaveBeenCalledWith('image/image-hash', new TextEncoder().encode('image'), { httpMetadata: { contentType: 'image/png' } })
    expect(cachePut).toHaveBeenCalledOnce()
  })

  test('limits actual image bytes even when the upstream length is small', async () => {
    const { ctx, put, cachePut } = mediaContext()
    const cancel = vi.fn()
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(3 * 1024 * 1024 + 1))
      },
      cancel
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { headers: { 'Content-Type': 'image/png', 'Content-Length': '1' } }))
    const response = await handleImageProxy(ctx, mediaRequest())
    expect(response.status).toBe(302)
    expect(cancel).toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })

  test('does not cache unsolicited image partial responses', async () => {
    const { ctx, put, cachePut } = mediaContext()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('part', { status: 206, headers: { 'Content-Type': 'image/png', 'Content-Range': 'bytes 0-3/10' } }))
    const response = await handleImageProxy(ctx, mediaRequest())
    expect(response.status).toBe(206)
    expect(response.headers.get('Content-Range')).toBe('bytes 0-3/10')
    expect(await response.text()).toBe('part')
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })

  test('revalidates old large-object markers rather than redirecting unvalidated content', async () => {
    const { ctx, get, put, cachePut } = mediaContext()
    get.mockResolvedValue({ body: new Response('1').body, customMetadata: { large: '1' } })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('html', { headers: { 'Content-Type': 'text/html' } }))
    expect((await handleImageProxy(ctx, mediaRequest())).status).toBe(415)
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })

  test('serves full and partial video over real HTTP and binds the signature to the source', async () => {
    const { createServer } = await import('node:http')
    const { createHash } = await import('node:crypto')
    vi.mocked(hashMD5).mockImplementation(async value => createHash('md5').update(value).digest('hex'))
    const requests: Array<string | undefined> = []
    const server = createServer((request, response) => {
      requests.push(request.headers.range)
      response.setHeader('Content-Type', 'video/mp4')
      response.setHeader('Accept-Ranges', 'bytes')
      if (request.headers.range) {
        response.writeHead(206, { 'Content-Range': 'bytes 0-4/10', 'Content-Length': '5' })
        response.end('video')
      } else {
        response.writeHead(200, { 'Content-Length': '10' })
        response.end('video-body')
      }
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address() as import('node:net').AddressInfo
      const nativeFetch = globalThis.fetch
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        expect(String(input)).toBe('https://fixture.example/video.mp4')
        const local = await nativeFetch(`http://127.0.0.1:${address.port}/video.mp4`, init)
        return new Response(local.body, { status: local.status, headers: local.headers })
      })
      const source = encodeURIComponent('https://fixture.example/video.mp4')
      const digest = createHash('md5')
        .update(source + 'salt')
        .digest('hex')
      const query = new URLSearchParams({ u: source, r: '', d: digest })
      const { ctx, put, cachePut } = mediaContext()
      const url = `https://api.example/static/image?${query}`
      const full = await handleImageProxy(ctx, new Request(url))
      expect(full.status).toBe(200)
      expect(await full.text()).toBe('video-body')
      const partial = await handleImageProxy(ctx, new Request(url, { headers: { Range: 'bytes=0-4' } }))
      expect(partial.status).toBe(206)
      expect(partial.headers.get('Content-Range')).toBe('bytes 0-4/10')
      expect(await partial.text()).toBe('video')
      query.set('u', source + 'tampered')
      const rejected = await handleImageProxy(ctx, new Request(`https://api.example/static/image?${query}`, { headers: { Range: 'bytes=0-4' } }))
      expect(rejected.status).toBe(403)
      expect(requests).toEqual([undefined, 'bytes=0-4'])
      expect(put).not.toHaveBeenCalled()
      expect(cachePut).not.toHaveBeenCalled()
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => (error ? reject(error) : resolve())))
    }
  })

  test.each(['http://127.0.0.1/', 'http://169.254.169.254/', 'http://[::ffff:127.0.0.1]/'])('rejects signed private targets before both cache layers: %s', async source => {
    const { ctx, get, match } = mediaContext()
    const fetch = vi.spyOn(globalThis, 'fetch')
    const query = new URLSearchParams({ u: encodeURIComponent(source), r: '', d: 'valid-digest' })
    expect((await handleImageProxy(ctx, new Request(`https://api.example/static/image?${query}`))).status).toBe(400)
    for (const fn of [get, match, fetch]) expect(fn).not.toHaveBeenCalled()
  })

  test('rejects a private redirect without caching', async () => {
    const { ctx, put, cachePut } = mediaContext()
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'http://10.0.0.1/' } }))
    expect((await handleImageProxy(ctx, mediaRequest())).status).toBe(502)
    expect(fetch).toHaveBeenCalledOnce()
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })

  test('enforces the streaming video byte budget without buffering or caching', async () => {
    const { ctx, put, cachePut } = mediaContext()
    const chunk = new Uint8Array(1024 * 1024)
    const cancel = vi.fn()
    const body = new ReadableStream({
      pull(controller) {
        controller.enqueue(chunk)
      },
      cancel
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { headers: { 'Content-Type': 'video/mp4' } }))
    const response = await handleImageProxy(ctx, mediaRequest({ Range: 'bytes=0-' }))
    const reader = response.body!.getReader()
    for (let i = 0; i < 128; i++) expect((await reader.read()).value?.byteLength).toBe(chunk.byteLength)
    await expect(reader.read()).rejects.toThrow('byte budget')
    expect(cancel).toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })

  test('preserves an unsatisfiable range without forwarding an error body', async () => {
    const { ctx, put, cachePut } = mediaContext()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('html-error', { status: 416, headers: { 'Content-Type': 'text/html', 'Content-Range': 'bytes */10' } }))
    const response = await handleImageProxy(ctx, mediaRequest({ Range: 'bytes=100-' }))
    expect(response.status).toBe(416)
    expect(response.headers.get('Content-Range')).toBe('bytes */10')
    expect(await response.text()).toBe('')
    expect(put).not.toHaveBeenCalled()
    expect(cachePut).not.toHaveBeenCalled()
  })
})
