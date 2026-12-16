// Run from the repository root after a production-profile Web build:
// node apps/web/tests/fixtures/article-loading/katex-browser-harness.mjs
// The metadata service and article bodies are synthetic. No account services are required.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'

const root = process.cwd()
const webRequire = createRequire(join(root, 'apps/web/package.json'))
const wranglerRequire = createRequire(webRequire.resolve('wrangler/package.json'))
const { Miniflare, convertV4MiniflareOptions } = wranglerRequire('miniflare')
const { chromium } = createRequire(webRequire.resolve('@nuxt/test-utils'))('playwright-core')
const katex = webRequire('katex')
const dist = join(root, 'apps/web/dist')
const worker = join(dist, '_worker.js')
const plain = '00000000-0000-4000-8000-000000000101'
const math = '00000000-0000-4000-8000-000000000102'
const outline = '00000000-0000-4000-8000-000000000103'
const ids = new Set([plain, math, outline])
const storageKey = id => 'html/body/' + id + '.html'
const mime = {
  '.css': 'text/css', '.js': 'application/javascript', '.mjs': 'application/javascript', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'
}
function staticAsset(path) {
  if (path.startsWith('/_worker.js') || path.startsWith('/_routes.json')) return
  const file = resolve(dist, '.' + path)
  const extension = /\.[^.\/]+$/.exec(file)?.[0]
  if (!mime[extension] || !file.startsWith(dist + '/') || !existsSync(file)) return
  return new Response(readFileSync(file), { headers: { 'content-type': mime[extension] } })
}
const runtime = new Miniflare(await convertV4MiniflareOptions({
  workers: [{
  modules: readdirSync(worker, { recursive: true }).filter(file => /\.(?:m?js|wasm)$/.test(file)).map(file => ({
    type: file.endsWith('.wasm') ? 'CompiledWasm' : 'ESModule', path: join(worker, file)
  })),
  modulesRoot: worker,
  compatibilityDate: '2026-05-26',
  compatibilityFlags: ['nodejs_compat'],
  r2Buckets: ['OSS'],
  serviceBindings: {
    ASSETS: async request => staticAsset(new URL(request.url).pathname) || new Response(null, { status: 404 }),
    BACKEND: async request => {
      const url = new URL(request.url)
      const id = url.searchParams.get('uuid')
      if (url.pathname !== '/content/meta' || !ids.has(id)) return new Response(null, { status: 404 })
      return Response.json({
        uuid: id, title: id === math ? 'Rendered math example' : 'Plain example', target_url: 'https://source.example.test/public',
        content_key: storageKey(id), content_cover: '', created_at: '2026-05-26T00:00:00Z',
        type: 'article', role: 'visitor', tags: [], outline: id === outline ? 'Sample $x^2+y^2=z^2$' : ''
      })
    }
  }
  }]
}))
const server = createServer(async (req, res) => {
  try {
    const local = new URL(req.url, 'http://localhost')
    const response = staticAsset(local.pathname) || await runtime.dispatchFetch('https://reader.example.test' + req.url)
    const headers = Object.fromEntries(response.headers)
    delete headers['content-encoding']
    delete headers['content-length']
    res.writeHead(response.status, headers)
    if (response.body) Readable.fromWeb(response.body).pipe(res)
    else res.end()
  } catch (err) {
    console.error(err.message)
    res.writeHead(500).end()
  }
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const bucket = await runtime.getR2Bucket('OSS')
  await bucket.put(storageKey(plain), '<p id="article-paragraph">This plain article has a link and mentions katex as text.</p><p><a href="/b/' + math + '">Open formula example</a></p>')
  await bucket.put(storageKey(outline), '<p>Plain article with a saved outline.</p>')
  await bucket.put(storageKey(math), '<p id="article-paragraph">The saved equation is ' + katex.renderToString('x^2 + y^2 = z^2') + '.</p>')
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const origin = 'http://127.0.0.1:' + server.address().port
  const path = id => origin + '/b/' + id
  const readSSR = async id => {
    const response = await fetch(path(id))
    assert.equal(response.status, 200)
    return { headers: response.headers, body: await response.text() }
  }
  const getStyles = html => [...html.matchAll(/<link\b[^>]*\bhref="([^"]+\.css)"[^>]*>/g)].map(match => match[1])
  const plainSSR = await readSSR(plain)
  const mathSSR = await readSSR(math)
  assert.match(plainSSR.body, /This plain article has a link/)
  assert.match(mathSSR.body, /class="katex"/)
  assert(!getStyles(plainSSR.body).some(link => /katex/i.test(link)), 'plain document cannot reference the math asset')
  const mathLink = getStyles(mathSSR.body).find(link => /katex/i.test(link))
  if (!mathLink) console.log('Math head links', getStyles(mathSSR.body))
  assert(mathLink, 'formula document has an SSR stylesheet link')
  assert.equal(getStyles(mathSSR.body).filter(link => link === mathLink).length, 1)
  const asset = await fetch(new URL(mathLink, origin))
  console.log({ mathLink, path: new URL(mathLink, origin).pathname, status: asset.status })
  assert.equal(asset.status, 200)
  assert.match(asset.headers.get('content-type'), /^text\/css/)
  const css = await asset.text()
  assert.match(css, /\.katex-mathml/)
  const font = css.match(/url\(["']?([^)"']+\.woff2)/)?.[1]
  assert(font)
  assert.equal((await fetch(new URL(font, new URL(mathLink, origin)))).status, 200)
  for (const href of getStyles(plainSSR.body)) {
    const otherCss = await (await fetch(new URL(href, origin))).text()
    assert.doesNotMatch(otherCss, /@font-face\s*\{[^}]*KaTeX_/i)
  }
  const warm = await readSSR(math)
  assert.match(warm.body, /class="katex"/)
  assert(getStyles(warm.body).includes(mathLink))

  const mathScreen = []
  for (const [width, theme] of [[390, 'light'], [768, 'eink'], [1280, 'dark']]) {
    const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 844 } })
    await noJs.addCookies([{ name: 'slax-color-mode', value: theme, url: origin }])
    await noJs.route(url => url.origin !== origin && !['data:', 'blob:'].includes(url.protocol), route => route.abort())
    const firstPaint = await noJs.newPage()
    await firstPaint.goto(path(math), { waitUntil: 'load' })
    const painted = await firstPaint.locator('.article-body .katex').evaluate(element => ({
      mathml: getComputedStyle(element.querySelector('.katex-mathml')).position,
      visible: element.querySelector('.katex-html').getBoundingClientRect().width > 0,
      ordered: element.querySelector('.mbin').getBoundingClientRect().left > element.querySelector('.mathnormal').getBoundingClientRect().left,
      semanticMath: Boolean(element.querySelector('math')),
      duplicateHidden: element.querySelector('.katex-html').getAttribute('aria-hidden') === 'true'
    }))
    assert.deepEqual(painted, { mathml: 'absolute', visible: true, ordered: true, semanticMath: true, duplicateHidden: true })
    mathScreen.push({ theme, width, ...painted })
    await noJs.close()
  }

  let settledWidth
  for (const scenario of ['delayed', 'unavailable', 'stalled', 'outline', 'hydrated']) {
    const context = await browser.newContext({
      viewport: { width: scenario === 'outline' ? 1600 : 390, height: 960 },
      serviceWorkers: 'block'
    })
    await context.route(url => url.origin !== origin && !['data:', 'blob:'].includes(url.protocol), route => route.abort())
    const page = await context.newPage()
    let requests = 0
    let release
    const stalled = new Promise(resolve => { release = resolve })
    await page.route('**' + mathLink, async route => {
      requests++
      if (scenario === 'unavailable') return route.abort()
      if (scenario === 'stalled') await stalled
      if (scenario === 'delayed' || scenario === 'outline') await new Promise(resolve => setTimeout(resolve, 600))
      await route.continue()
    })
    await page.addInitScript(() => {
      window.formulaFrames = []
      function sample() {
        const root = document.querySelector('.article-body .katex, .panel-outline-text .katex')
        if (root) {
          window.formulaFrames.push({
            math: root.querySelector('.katex-mathml').offsetWidth,
            html: root.querySelector('.katex-html').offsetWidth
          })
        }
        requestAnimationFrame(sample)
      }
      sample()
    })
    const navigate = id => page.evaluate(uid => document.querySelector('#slax-reader-dweb').__vue_app__.config.globalProperties.$router.push('/b/' + uid), id)
    await page.goto(path(scenario === 'outline' ? outline : scenario === 'hydrated' ? math : plain))
    await page.waitForFunction(() => document.querySelector('#slax-reader-dweb')?.__vue_app__?.config.globalProperties.$router)
    if (scenario !== 'outline' && scenario !== 'hydrated') {
      assert.equal(requests, 0)
      await navigate(math)
    }
    await page.waitForFunction(() => window.formulaFrames.length >= 2, undefined, { timeout: 6000 })
    const first = await page.evaluate(() => window.formulaFrames[0])
    if (scenario === 'unavailable' || scenario === 'stalled') {
      assert(first.math > 1 && first.html === 0, 'Native math must be readable while the sheet is unavailable')
      release()
    } else {
      assert(first.math === 1 && first.html > 1, 'The first formula frame must already be styled')
    }
    if (scenario !== 'unavailable') {
      await page.waitForFunction(() => window.formulaFrames.at(-1).math === 1, undefined, { timeout: 5000 })
    }
    if (scenario === 'delayed' || scenario === 'hydrated') {
      await navigate(plain)
      await page.getByText('Open formula example').waitFor()
      await navigate(math)
      await page.waitForFunction(() => document.querySelector('.article-body .katex-mathml')?.offsetWidth === 1)
      const width = await page.locator('.article-body .katex').evaluate(async element => {
        await document.fonts.ready
        return element.offsetWidth
      })
      if (settledWidth !== undefined) assert.equal(width, settledWidth, 'SSR and SPA math must settle at the same width')
      settledWidth = width
    }
    const duplicates = await page.evaluate(() => window.formulaFrames.filter(frame => frame.math > 1 && frame.html > 1).length)
    assert.equal(duplicates, 0)
    assert.equal(requests, 1)
    console.log({ scenario, first, requests, duplicates })
    await context.close()
  }
} finally {
  await browser.close()
  server.close()
  await runtime.dispose()
}
