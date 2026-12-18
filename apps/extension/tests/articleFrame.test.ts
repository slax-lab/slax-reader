import { captureCrossOriginArticle } from '../src/entrypoints/background/articleFrame'
import { build } from 'esbuild'
import { existsSync } from 'node:fs'
import { type Browser as Chrome, chromium } from 'playwright-core'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const pageUrl = 'https://viewer.test/read'
const url = 'https://docs.viewer.test/article'
const title = 'The history of video'
const sender = { id: 'test', frameId: 0, documentId: 'top', tab: { id: 8, url: pageUrl }, url: pageUrl } as Browser.runtime.MessageSender
const request = { pageUrl, url, title }
const top = { frameId: 0, documentId: 'top', result: true }
const child = { frameId: 3, documentId: 'child', result: true }

afterEach(() => vi.unstubAllGlobals())

it('reads only the selected document in the sending tab and rejects navigation or ambiguity', async () => {
  const article = { base: url, html: '<article>Selected</article>' }
  const read = [{ ...child, result: article }]
  const executeScript = vi.fn().mockResolvedValueOnce([top, child]).mockResolvedValueOnce(read).mockResolvedValueOnce([top, child])
  const contains = vi.fn(async () => true)
  vi.stubGlobal('browser', { runtime: { id: 'test' }, permissions: { contains }, scripting: { executeScript } })
  expect(await captureCrossOriginArticle(sender, request)).toEqual(article)
  expect(contains).toHaveBeenCalledWith({ origins: ['https://docs.viewer.test/*'] })
  expect(executeScript.mock.calls[1][0]).toMatchObject({ target: { tabId: 8, documentIds: ['child'] }, world: 'ISOLATED', args: [url] })
  for (const frames of [[top], [top, child, child], [{ ...top, documentId: 'other' }, child]]) {
    executeScript.mockClear().mockResolvedValueOnce(frames)
    expect(await captureCrossOriginArticle(sender, request)).toBeNull()
    expect(executeScript).toHaveBeenCalledOnce()
  }
  executeScript.mockResolvedValueOnce([top, child]).mockResolvedValueOnce(read).mockResolvedValueOnce([top, { ...child, documentId: 'replacement' }])
  expect(await captureCrossOriginArticle(sender, request)).toBeNull()
})

it('rejects unauthorized senders and unrelated or denied frame origins before injection', async () => {
  const executeScript = vi.fn()
  const contains = vi.fn(async () => false)
  vi.stubGlobal('browser', { runtime: { id: 'test' }, permissions: { contains }, scripting: { executeScript } })
  for (const change of [{ id: 'other' }, { documentId: undefined }, { frameId: 1 }, { tab: undefined }, { url }]) {
    expect(await captureCrossOriginArticle({ ...sender, ...change }, request)).toBeNull()
  }
  for (const other of ['https://notviewer.test', 'https://viewer.test.third.test', 'http://docs.viewer.test', 'https://user@docs.viewer.test', 'about:blank']) {
    expect(await captureCrossOriginArticle(sender, { ...request, url: other })).toBeNull()
  }
  expect(contains).not.toHaveBeenCalled()
  expect(await captureCrossOriginArticle(sender, request)).toBeNull()
  expect(executeScript).not.toHaveBeenCalled()
})

// Test actual layout, same-origin frame access and detached serialization when Chrome is available.
const executablePath = process.env.CHROME_PATH || chromium.executablePath()
declare const collector: typeof import('../src/utils/website')
declare const calls: number
describe.skipIf(!existsSync(executablePath))('rendered article frame', () => {
  let chrome: Chrome
  let script: string
  const prose = '<p>Opening paragraph with enough original prose to describe the document in detail.</p><p>Closing paragraph gives the reader a useful conclusion rather than a list of links.</p>'
  beforeAll(async () => {
    const result = await build({ entryPoints: ['src/utils/website.ts'], bundle: true, globalName: 'collector', write: false, define: { 'process.env.PUBLIC_BASE_URL': '"https://reader.test"' } })
    script = result.outputFiles[0].text
    chrome = await chromium.launch({ executablePath })
  })
  afterAll(() => chrome?.close())

  async function capture(body: string, childBody = prose, src = '/article', message = 'throw Error("denied")') {
    const page = await chrome.newPage()
    try {
      const shell = `<title>${title}</title><header><img>Toolbar</header>${body}<main><iframe title="${title}" src="${src}" style="width:95vw;height:90vh"></iframe></main>`
      await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: route.request().url() === pageUrl ? shell : `<base href="/assets/"><main>${childBody}</main>` }))
      await page.goto(pageUrl)
      await page.addScriptTag({ content: `${script}\nlet calls=0; const browser={runtime:{sendMessage:async ()=>{calls++;${message}}}}` })
      return await page.evaluate(async () => {
        const before = document.body.innerHTML
        const info = await collector.getWebSiteInfo()
        const copy = document.createElement('template')
        copy.innerHTML = info.content
        const frame = copy.content.querySelector<HTMLIFrameElement>('main iframe')!
        return { url: info.target_url, title: info.target_title, base: frame.dataset.slaxFrameBase, html: frame.dataset.slaxFrameHtml, src: frame.getAttribute('src'), unchanged: before === document.body.innerHTML, calls }
      })
    } finally { await page.close() }
  }

  it('uses the child base and returns sanitized article prose only on the detached copy', async () => {
    const result = await capture('', `<article><h1>Heading</h1>${prose}<a href="next">Next</a><img src="photo.jpg" onerror="void 0"><form><input value="private"></form><script>void 0</script><button>Share</button><div style="display:none">private</div><iframe srcdoc="private"></iframe></article>`)
    expect(result).toMatchObject({ url: pageUrl, title, src: 'https://viewer.test/article', base: 'https://viewer.test/assets/', unchanged: true })
    expect(result.html).toBe(`<article><h1>Heading</h1>${prose}<a href="next">Next</a><img src="photo.jpg"></article>`)
  })

  it('keeps headings and text inside wrapper tags instead of dropping their subtree', async () => {
    const childBody = `<article><header><h1>Title inside header</h1></header>${prose}<q>Inline quote</q><details><summary>More</summary>${prose}</details></article>`
    const result = await capture('', childBody)
    expect(result.html).toContain('<h1>Title inside header</h1>')
    expect(result.html).toContain('Inline quote')
    expect(result.html).toContain('More')
  })

  it('retains the unresolved marker for denied, changed, non-prose or nested viewers', async () => {
    expect(await capture('', prose, url)).toMatchObject({ html: '', calls: 1 })
    expect((await capture('', prose, url, `document.querySelector('iframe').src='/changed';return {base:'${url}',html:'wrong'}`)).html).toBe('')
    expect((await capture('', '<iframe srcdoc="private"></iframe>')).html).toBe('')
    expect((await capture('', `<a href="/other">${prose}</a>`)).html).toBe('')
    expect((await capture('', `<input type="password">${prose}`)).html).toBe('')
  })

  it.each([
    '<img src="/tracking.gif" width="1" height="1" alt="">',
    '<aside><p>About this viewer</p></aside><form><p>Document controls</p></form><div aria-hidden="true">Hidden status</div><div inert>Inactive menu</div>'
  ])('captures a dominant frame beside parent viewer chrome or a tracking pixel: %s', async body => {
    const result = await capture(body)
    expect(result.html).toContain(prose)
    expect(result.unchanged).toBe(true)
    expect(await capture(body, prose, url)).toMatchObject({ html: '', unchanged: true, calls: 1 })
  })

  it('never promotes parent prose, media, obscured, hidden, ambiguous or auxiliary embeds', async () => {
    for (const body of ['<article><p>Note</p></article>', '<img src="photo">', '<img srcset="photo 1x">', '<video></video>', '<style>iframe {opacity:0}</style>', '<div style="position:fixed;inset:0"></div>', '<iframe></iframe>']) {
      expect(await capture(body, prose, url)).toMatchObject({ html: undefined, calls: 0 })
    }
    for (const src of ['/payment', '/player', '/sign-in', 'https://third.test/', 'http://[invalid']) expect((await capture('', prose, src)).html).toBeUndefined()
  })
})
