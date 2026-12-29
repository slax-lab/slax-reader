// Real Web hooks, browser collector and intake with a synthetic renderer and local stores.
// Run: node apps/web/tests/fixtures/article-loading/article-rum-browser.mjs
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../../..', import.meta.url))
const api = resolve(web, '../api')
const require = createRequire(resolve(web, 'package.json'))
const { build } = createRequire(require.resolve('wrangler'))('esbuild')
const { chromium } = createRequire(require.resolve('@nuxt/test-utils'))('playwright-core')
const h3 = require('h3')
const serverBundle = await build({
  stdin: {
    resolveDir: web,
    contents: `
      export { default as lookup } from './server/middleware/share-cache'
      export { default as store } from './server/plugins/share-cache'
      export { default as timing } from './server/plugins/article-request-timing'
      export { handleArticleRum } from '../api/src/handler/http/articleRum'
    `
  },
  alias: { '@': resolve(api, 'src') },
  external: ['h3'],
  bundle: true, format: 'cjs', platform: 'node', write: false
})

const options = { app: { buildId: 'article-rum-browser-fixture' }, public: { COOKIE_TOKEN_NAME: 'token', slaxEnv: 'production' } }
const cached = new Map()
let metadata = { role: 'visitor', title: 'fixture version 1' }
let revoked = false
Object.assign(globalThis, {
  defineNitroPlugin: plugin => plugin,
  defineEventHandler: h3.defineEventHandler,
  getRequestURL: h3.getRequestURL,
  setResponseHeader: h3.setResponseHeader,
  useRuntimeConfig: () => options,
  caches: { default: {
    match: async key => cached.get(key.url)?.clone(),
    put: async (key, response) => { cached.set(key.url, response.clone()) }
  } }
})
const module = { exports: {} }
new Function('module', 'exports', 'require', serverBundle.outputFiles[0].text)(module, module.exports, require)
const { lookup, store, timing, handleArticleRum } = module.exports
const hooks = new Map()
const hook = (name, handler) => hooks.set(name, handler)
timing({ hooks: { hook } })
store({ hooks: { hook } })

const image = await readFile(resolve(web, 'app/assets/images/guide-banner-cover-1.png'))
let requests = 0
let revalidations = 0
let script
let readerOrigin
const app = h3.createApp({ onRequest: hooks.get('request'), onBeforeResponse: hooks.get('beforeResponse') })
app.use(h3.defineEventHandler(async event => {
  const path = h3.getRequestURL(event).pathname
  const cacheControl = path === '/b/history-cache' ? 'public, max-age=300' :
    ['/b/restore', '/b/revalidate'].includes(path) ? 'no-cache' : 'no-store'
  h3.setResponseHeader(event, 'Cache-Control', cacheControl)
  if (path === '/app.js') {
    h3.setResponseHeader(event, 'Content-Type', 'text/javascript')
    return script
  }
  if (path === '/fixture-sw.js') {
    h3.setResponseHeader(event, 'Content-Type', 'text/javascript')
    return `
      self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
      self.addEventListener('fetch', event => {
        if (event.request.mode === 'navigate') event.respondWith(fetch(event.request));
      });
    `
  }
  if (path === '/hero.png' || path === '/pending-hero.png') {
    if (path === '/pending-hero.png') await setTimeout(250)
    h3.setResponseHeader(event, 'Content-Type', 'image/png')
    return image
  }
  if (!path.startsWith('/b/')) return '<!doctype html><title>Other page</title>Other page'
  requests++
  if (path === '/b/revalidate') {
    h3.setResponseHeader(event, 'ETag', '"stored-document"')
    if (h3.getRequestHeader(event, 'if-none-match') === '"stored-document"') {
      revalidations++
      return h3.sendNoContent(event, 304)
    }
  }
  event.context.cloudflare = { env: { BACKEND: { fetch: async () => revoked ? new Response(null, { status: 404 }) : Response.json(metadata) } } }
}))
app.use(lookup)
app.use(h3.defineEventHandler(async event => {
  h3.setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  if (revoked) {
    h3.setResponseStatus(event, 404)
    return '<!doctype html><title>Refused</title><h1>Article unavailable</h1><script type="module" src="/app.js"></script>'
  }
  const path = h3.getRequestURL(event).pathname
  const imageUrl = path === '/b/pending-lcp' ? '/pending-hero.png' : path === '/b/image' ? '/hero.png' : undefined
  const hero = imageUrl ? '<img src="' + imageUrl + '" width="600" height="350" alt="Fixture image">' : ''
  const body = '<!doctype html><title>Article fixture</title><p style="font:28px system-ui">Readable fixture paragraph for Largest Contentful Paint.</p>' + hero +
    '<button id="finish">Finish</button><a href="/elsewhere">Leave</a><script type="module" src="/app.js"></script>'
  event.context.__snapshotCacheMetadata = metadata
  await hooks.get('render:response')({ statusCode: 200, body, headers: {} }, { event })
  return body
}))
async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}
const records = []
const posts = []
let failIntake = false
const receiver = createServer(async (req, res) => {
  const request = new Request('http://' + req.headers.host + req.url, {
    method: req.method, headers: req.headers, body: Readable.toWeb(req), duplex: 'half'
  })
  posts.push({ path: req.url, method: req.method, headers: req.headers })
  const response = failIntake
    ? new Response(null, { status: 503, headers: { 'Access-Control-Allow-Origin': readerOrigin } })
    : await handleArticleRum(request, readerOrigin)
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end()
})
const reader = createServer(h3.toNodeListener(app))
const info = console.info
console.info = (...args) => {
  if (args[0]?.event === 'article.cache_rum') records.push(args[0])
  else info(...args)
}
let browser
try {
  const apiOrigin = await listen(receiver)
  readerOrigin = await listen(reader)
  options.public.DWEB_API_BASE_URL = apiOrigin
  const clientBundle = await build({
    stdin: {
      resolveDir: web,
      contents: "import plugin from './app/plugins/article-rum.client'; plugin.setup(); window.fixtureReady = true"
    },
    alias: { '~': resolve(web, 'app') },
    inject: ['fixture-adapter'],
    plugins: [{ name: 'test-nuxt', setup(builder) {
      builder.onResolve({ filter: /^fixture-adapter$/ }, () => ({ path: 'adapter', namespace: 'nuxt-fixture' }))
      builder.onLoad({ filter: /.*/, namespace: 'nuxt-fixture' }, () => ({ contents: `
        export const defineNuxtPlugin = value => value;
        export const useRuntimeConfig = () => (${JSON.stringify(options)});
        export const useError = () => ({ value: null });
        export const useRouter = () => ({
          currentRoute: { value: { path: location.pathname === '/b/redirected-before-start' ? '/elsewhere' : location.pathname } },
          afterEach(callback) {
            window.fixtureSoftNavigation = (path, failure) => callback({ path }, { path: location.pathname, matched: [{}] }, failure);
            return () => { delete window.fixtureSoftNavigation; };
          }
        });
      ` }))
    } }],
    bundle: true, format: 'esm', platform: 'browser', write: false, minify: true
  })
  script = clientBundle.outputFiles[0].text
  browser = await chromium.launch({
    channel: 'chrome', headless: true, ignoreDefaultArgs: ['--disable-back-forward-cache']
  })
  const context = await browser.newContext()
  const observePaint = () => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false })
    window.addEventListener('pageshow', event => { window.fixtureRestored = event.persisted })
    if (location.pathname === '/b/hidden') Object.defineProperty(document, 'visibilityState', { value: 'hidden' })
    new PerformanceObserver(list => {
      window.fixtureLcp = list.getEntries().at(-1)
      if (location.pathname === '/b/pending-lcp' && window.fixtureLcp?.url) {
        // This observer was registered ahead of the collector, so its image
        // notification fires while the collector's own entry is still queued.
        window.fixtureSoftNavigation?.('/b/another')
      }
    }).observe({ type: 'largest-contentful-paint', buffered: true })
  }
  await context.addInitScript(observePaint)
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const check = async (path, state, candidate, soft = false) => {
    console.log('Checking ' + path + ' (' + state + ')')
    const startRequests = requests
    const startPosts = posts.length
    const startRecords = records.length
    const target = new URL(path, readerOrigin)
    const response = await page.goto(target.href)
    assert.equal(response.status(), 200)
    assert.equal(await response.headerValue('server-timing'), 'slax-article-cache;desc="' + state + '"')
    assert.equal(await response.headerValue('x-bcache'), state === 'bypass' ? null : state === 'hit' ? 'hit' : 'store')
    await page.waitForFunction(expected => {
      return window.fixtureReady && window.fixtureLcp && Boolean(window.fixtureLcp.url) === (expected === 'image')
    }, candidate)
    assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation')[0].serverTiming[0]?.description), state)
    const delivered = page.waitForResponse(apiOrigin + '/rum/article-navigation')
    if (soft) {
      await page.evaluate(() => {
        window.fixtureSoftNavigation('/b/another', new Error('aborted'))
        if (!window.fixtureSoftNavigation) throw new Error('Failed navigation finalized LCP')
        window.fixtureSoftNavigation('/b/another')
      })
    } else {
      await page.locator('#finish').click()
    }
    assert.equal((await delivered).status(), failIntake ? 503 : 204)
    await page.locator('#finish').click()
    assert.equal(requests - startRequests, 1)
    assert.equal(posts.length - startPosts, 1)
    assert.equal(records.length - startRecords, failIntake ? 0 : 1)
    const post = posts.at(-1)
    assert.equal(post.method, 'POST')
    for (const key of ['cookie', 'authorization', 'referer']) assert.equal(post.headers[key], undefined)
    if (failIntake) return
    const record = records.at(-1)
    assert.equal(record.html_cache, state)
    assert.equal(record.candidate, candidate)
    assert.equal(record.ttfb_ms + record.discovery_ms + record.download_ms + record.render_ms, record.lcp_ms)
    assert.ok(!JSON.stringify(record).includes(target.pathname))
  }
  await check('/b/text', 'miss', 'text')
  await check('/b/text', 'hit', 'text', true)
  await check('/b/restore', 'miss', 'text')
  const beforeRestore = posts.length
  await Promise.all([page.waitForURL('**/elsewhere'), page.getByRole('link', { name: 'Leave' }).click()])
  await page.goBack({ waitUntil: 'commit' })
  await page.waitForFunction(() => window.fixtureRestored === true)
  await page.locator('#finish').click()
  assert.equal(posts.length, beforeRestore)
  assert.ok([...cached.values()].every(response => !response.headers.has('Server-Timing')))
  metadata = { ...metadata, title: 'fixture version 2' }
  await check('/b/text', 'rejected', 'text')
  await check('/b/image', 'miss', 'image')
  await check('/b/image', 'hit', 'image')
  await context.addCookies([{ name: 'token', value: 'fixture-only', url: readerOrigin }])
  await check('/b/text', 'bypass', 'text')
  await context.clearCookies()
  failIntake = true
  await check('/b/text', 'hit', 'text')
  revoked = true
  const refused = await page.goto(readerOrigin + '/b/text')
  assert.equal(refused.status(), 404)
  assert.equal(await refused.headerValue('server-timing'), null)
  await page.locator('h1').click()
  assert.equal(posts.length, 8)
  revoked = false
  failIntake = false
  cached.clear()
  await check('/b/text', 'miss', 'text')
  const hiddenPost = page.waitForResponse(apiOrigin + '/rum/article-navigation')
  await page.goto(readerOrigin + '/b/hidden')
  assert.equal((await hiddenPost).status(), 204)
  assert.equal(records.at(-1).lcp_ms, null)
  assert.equal(records.at(-1).html_cache, 'miss')
  const pendingPost = page.waitForResponse(apiOrigin + '/rum/article-navigation')
  const beforePending = posts.length
  await page.goto(readerOrigin + '/b/pending-lcp')
  assert.equal((await pendingPost).status(), 204)
  await page.locator('#finish').click()
  assert.equal(posts.length, beforePending + 1)
  assert.equal(records.at(-1).candidate, 'image', 'the pending image must replace the earlier text candidate')
  await check('/b/revalidate', 'miss', 'text')
  await page.reload()
  await page.waitForFunction(() => window.fixtureReady && window.fixtureLcp)
  const revalidatedPost = page.waitForResponse(apiOrigin + '/rum/article-navigation')
  await page.locator('#finish').click()
  assert.equal((await revalidatedPost).status(), 204)
  assert.equal(revalidations, 1)
  assert.equal(records.at(-1).html_cache, 'unknown', 'an HTTP cache revalidation must not reuse the stored marker')
  const beforeRedirect = posts.length
  await page.goto(readerOrigin + '/b/redirected-before-start')
  await page.waitForFunction(() => window.fixtureReady && window.fixtureLcp)
  assert.equal(await page.evaluate(() => typeof window.fixtureSoftNavigation), 'undefined')
  await page.locator('#finish').click()
  assert.equal(posts.length, beforeRedirect, 'the current Nuxt route no longer describes the initial document')
  const registerWorker = async page => {
    await page.goto(readerOrigin + '/elsewhere')
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/fixture-sw.js')
      await navigator.serviceWorker.ready
    })
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  }
  await registerWorker(page)
  await check('/b/text', 'hit', 'text')
  assert.ok(await page.evaluate(() => performance.getEntriesByType('navigation')[0].workerStart > 0))
  await browser.close()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const historyPage = await browser.newPage()
  await historyPage.addInitScript(observePaint)
  await registerWorker(historyPage)
  await historyPage.goto(readerOrigin + '/b/history-cache')
  await historyPage.waitForFunction(() => window.fixtureReady && window.fixtureLcp)
  const initialHistoryPost = historyPage.waitForResponse(apiOrigin + '/rum/article-navigation')
  await historyPage.locator('#finish').click()
  assert.equal((await initialHistoryPost).status(), 204)
  assert.equal(records.at(-1).html_cache, 'miss')
  const beforeBack = requests
  await Promise.all([historyPage.waitForURL('**/elsewhere'), historyPage.getByRole('link', { name: 'Leave' }).click()])
  await historyPage.goBack()
  await historyPage.waitForFunction(() => window.fixtureReady && window.fixtureLcp)
  const historyTiming = await historyPage.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0]
    return { type: navigation.type, workerStart: navigation.workerStart, marker: navigation.serverTiming[0]?.description }
  })
  assert.equal(historyTiming.type, 'back_forward')
  assert.ok(historyTiming.workerStart > 0)
  assert.equal(historyTiming.marker, 'miss')
  assert.equal(requests, beforeBack, 'the history navigation must use the browser HTTP cache')
  const backPost = historyPage.waitForResponse(apiOrigin + '/rum/article-navigation')
  await historyPage.locator('#finish').click()
  assert.equal((await backPost).status(), 204)
  assert.equal(records.at(-1).html_cache, 'unknown')
  console.log('Chrome fixture passed: text and image cold/hit, rejected, bypass, refused, cache reset, soft navigation, BFCache, simulated background load, duplicate events, pending image at soft navigation, HTTP revalidation, service-worker network and HTTP-cache history delivery, pre-setup route redirect, and failed intake')
  console.log('Minified client fixture bundle: ' + Buffer.byteLength(script) + ' bytes')
} finally {
  console.info = info
  await browser?.close()
  receiver.close()
  reader.close()
}
