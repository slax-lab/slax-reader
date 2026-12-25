// Isolated component-level baseline. No application server, account, or stored PDF is used.
// Set SLAX_DEPS to a checkout with node_modules and PLAYWRIGHT_BROWSERS_PATH if needed.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const root = resolve(import.meta.dirname, '../../../../..')
const deps = process.env.SLAX_DEPS || root
const req = createRequire(resolve(deps, 'apps/web/package.json'))
const pdfRoot = resolve(req.resolve('pdfjs-dist/package.json'), '..')
const ts = req('typescript')
const { chromium } = await import(process.env.SLAX_PLAYWRIGHT || req.resolve('playwright-core'))
const sourcePath = 'apps/web/app/components/Article/Pdf/InlinePdfViewer.ts'
const isBaseline = !!process.env.SLAX_BASELINE
const source = isBaseline ? execFileSync('git', ['show', `${process.env.SLAX_BASELINE}:${sourcePath}`], { cwd: root, encoding: 'utf8' }) : await readFile(resolve(root, sourcePath), 'utf8')

// Minimal valid PDF with predictable lines, columns and page boundaries.
function makePdf(pages = 2) {
  const objects = []
  const add = s => (objects.push(s), objects.length)
  add('<< /Type /Catalog /Pages 2 0 R >>')
  add(`<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`)
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  for (let i = 0; i < pages; i++) {
    const stream = `BT /F1 16 Tf 60 740 Td (Page ${i + 1} first line) Tj 0 -28 Td (Second line for selection) Tj 260 28 Td (Column two first line) Tj 0 -28 Td (Column two second line) Tj ET`
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`)
    add(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`)
  }
  const target = Number(process.env.SLAX_BYTES || 0)
  if (target > 0) { const padding = 'x'.repeat(Math.max(0, target - 4096)); add(`<< /Length ${padding.length} >>\nstream\n${padding}\nendstream`) }
  let data = '%PDF-1.4\n'; const offsets = [0]
  for (let i = 0; i < objects.length; i++) { offsets.push(Buffer.byteLength(data)); data += `${i + 1} 0 obj\n${objects[i]}\nendobj\n` }
  const xref = Buffer.byteLength(data)
  data += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(data)
}
const moduleDir = 'apps/web/app/components/Article/Pdf'
const extraModules = isBaseline ? {} : Object.fromEntries(await Promise.all(['transfer'].map(async name => [name, await readFile(resolve(root, moduleDir, name + '.ts'), 'utf8')])))
const fixture = makePdf(Number(process.env.SLAX_PAGES || 2))
const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/pdf/web/pdf_viewer.css">
<style>
body{margin:0;padding-top:90px}
.pdfViewer{width:816px;margin:auto;padding:0;min-height:96px;overflow-anchor:none}
.pdf-page-slot{width:100%;overflow-x:auto;overflow-y:hidden;margin-bottom:0;scroll-margin-top:84px}
.pdfViewer .page{margin:0 auto;border:0;box-shadow:none;flex-shrink:0;background:transparent}
.textLayer:not(.selectionRendering) ::selection{background:rgba(255,200,100,.4)}
${isBaseline ? '' : '.textLayer span[role="presentation"]{overflow:clip}.textLayer br::selection{background:transparent!important}'}
</style>
<div id="viewer" class="pdfViewer" tabindex="0"></div>
<script type="module">
import * as pdf from '/pdf/legacy/build/pdf.mjs'
import {EventBus,PDFPageView} from '/pdf/web/pdf_viewer.mjs'
import {InlinePdfViewer} from '/viewer.js'
pdf.GlobalWorkerOptions.workerSrc='/pdf/legacy/build/pdf.worker.mjs'
const bus = new EventBus()
window.events = []
for (const e of ['pagesinit','pagerendered','visiblepaint','textlayerrendered','pageerror']) {
  bus.on(e,x=>window.events.push({event:e,page:x.pageNumber,time:performance.now(),error:!!x.error}))
}
const element = document.querySelector('#viewer')
const viewer = new InlinePdfViewer({element,eventBus:bus,PageView:PDFPageView,maxCanvasPixels:4000000,pageColors:{background:'#fff',foreground:'#000'}})
window.viewer = viewer
${isBaseline ? 'const options = {disableStream:true,disableAutoFetch:true}' : `
import {createPdfTransfer} from '/transfer.js'
const options = createPdfTransfer(pdf, '/fixture.pdf', ${fixture.length}, error => { throw error })
`}
const doc = await pdf.getDocument({url:'/fixture.pdf',...options}).promise
await viewer.setDocument(doc)
</script>`
let browser
try {
  browser = await chromium.launch({ headless: true, ...(process.env.SLAX_CHROME ? { channel: 'chrome' } : {}) })
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
  page.on('pageerror', e => console.error('pageerror:', e.message))
  const requests = []
  await page.route('**/*', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: html })
    const name = path.slice(1).replace(/\.js$/, '')
    if (name === 'viewer' || Object.hasOwn(extraModules, name)) {
      const body = ts.transpile(name === 'viewer' ? source : extraModules[name], { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 })
      return route.fulfill({ contentType: 'text/javascript', body })
    }
    if (path === '/fixture.pdf') {
      const range = route.request().headers().range
      const match = range?.match(/^bytes=(\d+)-(\d*)$/)
      const start = match ? Number(match[1]) : 0
      const end = match ? Math.min(match[2] ? Number(match[2]) : fixture.length - 1, fixture.length - 1) : fixture.length - 1
      requests.push({ range: range || null, bytes: end - start + 1 })
      const headers = { 'accept-ranges': 'bytes', 'content-length': String(end - start + 1), 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Accept-Ranges, Content-Length, Content-Range' }
      if (match) headers['content-range'] = `bytes ${start}-${end}/${fixture.length}`
      return route.fulfill({ status: match ? 206 : 200, headers, contentType: 'application/pdf', body: fixture.subarray(start, end + 1) })
    }
    if (path.startsWith('/pdf/')) {
      const file = resolve(pdfRoot, '.' + path.slice(4))
      if (!file.startsWith(pdfRoot + '/')) return route.abort()
      try { return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: await readFile(file) }) } catch { return route.abort() }
    }
    return route.abort()
  })
  await page.goto('http://pdf-fixture.invalid/')
  await page.waitForFunction(() => window.events?.some(e => e.event === 'textlayerrendered'), null, { timeout: 30000 })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const observedAfterTwoFrames = await page.evaluate(() => performance.now())
  const spans = page.locator('.textLayer span')
  async function drag(from, to) {
    // A second drag starting inside the old range drags the selected text in Chrome.
    await page.evaluate(() => getSelection()?.removeAllRanges())
    const a = await spans.nth(from).boundingBox(), b = await spans.nth(to).boundingBox()
    if (!a || !b) return null
    await page.mouse.move(a.x + (from > to ? a.width - 1 : 1), a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + (from > to ? 1 : b.width - 1), b.y + b.height / 2, { steps: 25 })
    await page.mouse.up()
    return page.evaluate(() => ({ native: getSelection()?.toString() }))
  }
  const selections = { forward: await drag(0, 1), reverse: await drag(1, 0), column: await drag(0, 2) }
  if (Number(process.env.SLAX_PAGES || 2) > 2) {
    await page.evaluate(() => { window.viewer.currentPageNumber = Number(window.viewer.pdfDocument.numPages) })
    await page.waitForFunction(() => window.events.some(e => e.event === 'textlayerrendered' && e.page === window.viewer.pdfDocument.numPages))
  }
  console.log(JSON.stringify({ browser: browser.version(), bytes: fixture.length, requests, events: await page.evaluate(() => window.events), observedAfterTwoFrames, views: await page.locator('.page').count(), spans: await spans.count(), canvases: await page.locator('canvas').count(), selections }, null, 2))
} finally { await browser?.close() }
