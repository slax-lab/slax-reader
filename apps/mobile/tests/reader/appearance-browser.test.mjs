import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {readerAssets} from '../../src/reader/embedded.generated.ts'

const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const require = createRequire(new URL('../../../extension/package.json', import.meta.url))
let chromium
try {({chromium} = require('playwright-core'))} catch {}

const paragraph = 'The reader changes type size without leaving this paragraph behind. '.repeat(16)
const pageHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
  html {scroll-behavior:auto}
  body {margin:0}
  p {margin:0;font-size:18px;line-height:30px}
  article[data-reader-size="large"] p {font-size:28px;line-height:44px}
</style></head><body><article id="prose"><div id="wrapper"><p id="p1">${paragraph}</p><p id="p2">${paragraph}</p></div><div id="leaf">${paragraph}</div></article></body></html>`

async function run(browser, unsupportedHas = false) {
  const results = {}
  for (const platform of ['ios', 'android']) {
    const page = await browser.newPage({viewport: {width: 390, height: 844}})
    try {
      await page.setContent(pageHtml)
      if (unsupportedHas) {
        await page.evaluate(() => {
          const queryAll = Element.prototype.querySelectorAll
          Element.prototype.querySelectorAll = function (selector) {
            if (String(selector).includes(':has(')) throw new SyntaxError('Unsupported :has()')
            return queryAll.call(this, selector)
          }
        })
      }
      const config = {pageId: 'appearance-browser', platform, appearance: {size: 'standard'}, rewriteImageTransports: false}
      await page.evaluate(() => {window.SlaxWebViewBridge = {}})
      await page.addScriptTag({
        content: readerAssets.nativeHostJs.replace('__SLAX_READER_CONFIGURATION__', JSON.stringify(config)),
      })
      results[platform] = await page.evaluate(async (android) => {
        const execute = (requestId, argument) => JSON.parse(window.__SlaxReaderHost.execute({
          operation: 'setAppearance', pageId: 'appearance-browser', requestId, argument,
        }))
        window.scrollTo(0, 0)
        const top = execute('top', {appearance: {size: 'small'}, documentTop: 0})
        const topSize = document.getElementById('prose').getAttribute('data-reader-size')
        const documentTop = android ? 180 : 0
        window.scrollTo(0, android ? 0 : 100)
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const element = document.getElementById('p1')
        const before = element.getBoundingClientRect()
        const point = android ? documentTop : innerHeight / 4
        const fraction = (point - before.top) / before.height
        const value = execute('large', {appearance: {size: 'large'}, documentTop})
        const after = element.getBoundingClientRect()
        const compensated = android ? (value.value?.delta ?? 0) : 0
        return {
          initial: top.status,
          topSize,
          status: value.status,
          delta: android ? value.value?.delta : window.scrollY - 100,
          height: android ? value.value?.height : null,
          size: document.getElementById('prose').getAttribute('data-reader-size'),
          anchorDrift: Math.abs(after.top + fraction * after.height - compensated - point),
          midParagraph: fraction > 0 && fraction < 1,
        }
      }, platform === 'android')
    } finally {
      await page.close()
    }
  }
  for (const result of Object.values(results)) {
    assert.equal(result.initial, 'fulfilled')
    assert.equal(result.topSize, 'small')
    assert.equal(result.status, 'fulfilled')
    assert.equal(result.size, 'large')
    assert.ok(result.delta > 0, 'the larger type creates a positive compensation')
    assert.ok(result.midParagraph, 'the reading point is inside the first paragraph')
    assert.ok(result.anchorDrift <= 1, 'the paragraph at the reading line stays in place')
  }
  return results
}

test('Mobile appearance reflow does not depend on :has()', {skip: !chromium || !existsSync(chrome)}, async () => {
  const browser = await chromium.launch({executablePath: chrome, headless: true})
  try {
    const control = await run(browser)
    assert.deepEqual(await run(browser, true), control)
  } finally {
    await browser.close()
  }
})
