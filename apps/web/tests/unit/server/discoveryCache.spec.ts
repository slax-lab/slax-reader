// @vitest-environment happy-dom
import { discoveryLocale, discoveryTheme, renderedLocale } from '../../../server/utils/discoveryCache'

import * as h3 from 'h3'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const config = { public: { COOKIE_TOKEN_NAME: 'token' } }
vi.mock('#app/nuxt', async original => ({ ...(await original<Record<string, unknown>>()), useRuntimeConfig: () => config }))
const cache = { match: vi.fn(), put: vi.fn(async () => {}) }
let lookup: ReturnType<typeof h3.toPlainHandler>
let render: (response: unknown, ctx: { event: h3.H3Event }) => Promise<void>

beforeAll(async () => {
  Object.assign(globalThis, {
    defineEventHandler: h3.defineEventHandler,
    getRequestURL: h3.getRequestURL,
    setResponseHeader: h3.setResponseHeader,
    useRuntimeConfig: () => config,
    defineNitroPlugin: (plugin: unknown) => plugin
  })
  const middleware = await import('../../../server/middleware/discovery-cache')
  const plugin = await import('../../../server/plugins/discovery-cache')
  // The renderer stand-in hands its response to the render hook, as Nuxt does
  const app = h3.createApp()
  app.use(middleware.default)
  app.use(
    h3.defineEventHandler(async event => {
      const response = {
        statusCode: 200,
        body: `<!DOCTYPE html><html  lang="${h3.getQuery(event).render ?? 'zh'}"><body>fresh</body></html>`,
        headers: { 'content-type': 'text/html;charset=utf-8' }
      }
      await render(response, { event })
      return response.body
    })
  )
  lookup = h3.toPlainHandler(app)
  ;(plugin.default as unknown as (app: unknown) => void)({ hooks: { hook: (_name: string, callback: typeof render) => (render = callback) } })
})

beforeEach(() => {
  vi.clearAllMocks()
  cache.match.mockResolvedValue(undefined)
  vi.stubGlobal('caches', { default: cache })
})
afterEach(() => vi.unstubAllGlobals())

const get = (path: string, headers: Record<string, string> = {}) => lookup({ method: 'GET', path, headers: { host: 'r.slax.test', ...headers } })
const header = (response: Awaited<ReturnType<typeof get>>, name: string) => new Headers(response.headers as never).get(name)
const keyOf = (call: unknown[]) => (call[0] as Request).url

describe('Discover HTML language', () => {
  it('follows the i18n cookie, then the best-ranked supported Accept-Language entry, then English', () => {
    expect(discoveryLocale('zh', 'en-US')).toBe('zh')
    expect(discoveryLocale('fr', 'zh-CN,zh;q=0.9')).toBe('zh')
    expect(discoveryLocale(undefined, 'en-US,en;q=0.9,zh-CN;q=0.8')).toBe('en')
    expect(discoveryLocale(undefined, 'fr-FR,zh-TW;q=0.6,en;q=0.5')).toBe('zh')
    expect(discoveryLocale(undefined, 'en;q=0.2,zh;q=0.8')).toBe('zh')
    expect(discoveryLocale(undefined, 'de, ja')).toBe('en')
    expect(discoveryLocale(undefined, 'zh;q=0, en;q=0.1')).toBe('en')
    expect(discoveryLocale(undefined, undefined)).toBe('en')
    expect(renderedLocale('<!DOCTYPE html><html  lang="zh"><head>')).toBe('zh')
  })
})

describe('Discover HTML edge copy', () => {
  it('stores an anonymous render per host and language, and serves it to the next visitor', async () => {
    const first = await get('/discovery', { 'accept-language': 'zh-CN,zh;q=0.9' })
    expect(header(first, 'x-dcache')).toBe('store')
    expect(keyOf(cache.put.mock.calls[0]!)).toBe('https://__dcache.slax__/v2/discovery?host=r.slax.test&locale=zh&theme=light')
    const stored = cache.put.mock.calls[0]![1] as unknown as Response
    expect(stored.headers.get('cache-control')).toBe('public, max-age=60')

    cache.match.mockResolvedValue(new Response('<html lang="zh">cached</html>', { headers: { 'content-type': 'text/html' } }))
    const second = await get('/discovery', { 'accept-language': 'zh-CN' })
    expect(second.body).toBe('<html lang="zh">cached</html>')
    expect(header(second, 'x-dcache')).toBe('hit')
    expect(keyOf(cache.match.mock.calls.at(-1)!)).toBe('https://__dcache.slax__/v2/discovery?host=r.slax.test&locale=zh&theme=light')

    await get('/discovery', { 'accept-language': 'en-US' })
    expect(keyOf(cache.match.mock.calls.at(-1)!)).toBe('https://__dcache.slax__/v2/discovery?host=r.slax.test&locale=en&theme=light')
  })

  it('keeps a separate copy per theme preference', async () => {
    expect(discoveryTheme(undefined)).toBe('light')
    expect(discoveryTheme('eink')).toBe('eink')
    expect(discoveryTheme('sepia')).toBeUndefined()
    await get('/discovery', { 'accept-language': 'zh-CN', cookie: 'slax-color-mode=dark' })
    expect(keyOf(cache.match.mock.calls.at(-1)!)).toBe('https://__dcache.slax__/v2/discovery?host=r.slax.test&locale=zh&theme=dark')
    expect(keyOf(cache.put.mock.calls.at(-1)!)).toBe('https://__dcache.slax__/v2/discovery?host=r.slax.test&locale=zh&theme=dark')
  })

  it('neither reads nor stores the copy for an unrecognized theme cookie', async () => {
    const response = await get('/discovery', { 'accept-language': 'zh-CN', cookie: 'slax-color-mode=sepia' })
    expect(response.body).toContain('fresh')
    expect(header(response, 'x-dcache')).toBeNull()
    expect(cache.match).not.toHaveBeenCalled()
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('does not store a render whose language differs from the key', async () => {
    const response = await get('/discovery?render=en', { 'accept-language': 'zh-CN' })
    expect(header(response, 'x-dcache')).toBeNull()
    expect(cache.put).not.toHaveBeenCalled()
  })

  it.each([
    ['a session cookie', { cookie: 'token=expired' }],
    ['an Authorization header', { authorization: 'Bearer abc' }]
  ])('renders for the request and never touches the copy with %s', async (_label, headers) => {
    const response = await get('/discovery', headers)
    expect(response.body).toContain('fresh')
    expect(header(response, 'cache-control')).toBe('private, no-store')
    expect(cache.match).not.toHaveBeenCalled()
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('leaves other pages alone', async () => {
    await get('/discovery-guide')
    await get('/c/Tech')
    expect(cache.match).not.toHaveBeenCalled()
    expect(cache.put).not.toHaveBeenCalled()
  })
})

it('uses the requested public language for both cache directions', async () => {
  await get('/zh/discovery', { cookie: 'i18n_redirected=en; slax_public_language=en' })
  expect(keyOf(cache.match.mock.calls[0]!)).toContain('/zh/discovery?host=r.slax.test&locale=zh')
  expect(keyOf(cache.put.mock.calls[0]!)).toBe(keyOf(cache.match.mock.calls[0]!))
  await get('/discovery?render=en', { cookie: 'i18n_redirected=zh; slax_public_language=en' })
  expect(keyOf(cache.put.mock.calls.at(-1)!)).toContain('/v2/discovery?host=r.slax.test&locale=en')
})

it('isolates the default language to restore on exit from the same explicit page', async () => {
  await get('/zh/discovery', { cookie: 'i18n_redirected=en' })
  const first = keyOf(cache.match.mock.calls.at(-1)!)
  await get('/zh/discovery', { cookie: 'i18n_redirected=zh' })
  expect(keyOf(cache.match.mock.calls.at(-1)!)).not.toBe(first)
})

it('separates a manual choice matching the default from an automatic visit', async () => {
  await get('/discovery', { cookie: 'i18n_redirected=zh' })
  const automatic = keyOf(cache.match.mock.calls.at(-1)!)
  await get('/discovery', { cookie: 'i18n_redirected=zh; slax_public_language=zh' })
  const manual = keyOf(cache.match.mock.calls.at(-1)!)
  expect(manual).not.toBe(automatic)
  expect(keyOf(cache.put.mock.calls.at(-1)!)).toBe(manual)
})
