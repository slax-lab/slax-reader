import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const root = path.resolve(import.meta.dirname, '..')
const scratch = path.join(root, 'build/pdf-browser')
const extensionBuild = process.env.SLAX_PDF_TEST_OUT_DIR || 'build/pdf-popup-e2e'
await mkdir(scratch, { recursive: true })
const embeddedTitle = 'Extension PDF metadata title'
const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>', '<< /Length 0 >>\nstream\n\nendstream', `<< /Title (${embeddedTitle}) >>`]
let pdf = '%PDF-1.4\n' + '% Sample data for a paused transfer\n'.repeat(200000)
const offsets = [0]
objects.forEach((object, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${object}\nendobj\n` })
const xref = Buffer.byteLength(pdf)
pdf += `xref\n0 5\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`
const bytes = Buffer.from(pdf)
const file = path.join(scratch, 'local 空 格.pdf')
await writeFile(file, bytes)
const requests = []
let enabled = true
const token = 'x.' + btoa(JSON.stringify({ id: 'test' })) + '.x'
let hold = ''
let pauseBody = false
let release
let bookmark = null
let rejectUrl = false
const bridge = `<!doctype html><script>
parent.postMessage({ type: 'slax-bridge-ready' }, '*')
addEventListener('message', async ({data}) => {
  if (typeof data?.id !== 'number') return
  const result = data.method === 'userInfo' ? {userId: 'test'} :
    {state: 'local', userKey: 'test', hasSynced: true, bookmark: await fetch('/lookup').then(r => r.json())}
  parent.postMessage({id: data.id, result}, '*')
})
</script>`
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', '*')
  if (req.method === 'OPTIONS') { res.end(); return }
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/x/ext-bridge') { res.setHeader('Content-Type', 'text/html'); res.end(bridge); return }
  if (url.pathname === '/lookup') { res.end(JSON.stringify(bookmark)); return }
  if (url.pathname === '/document.pdf' || url.pathname === '/download') { res.setHeader('Content-Type', 'application/pdf'); res.end(bytes); return }
  if (!url.pathname.startsWith('/v1/') && url.pathname !== '/events') { res.setHeader('Content-Type', 'text/html'); res.end('<html><title>HTML article</title><body>Normal article</body></html>'); return }
  const chunks = []
  for await (const chunk of req) {
    chunks.push(chunk)
    if (pauseBody && chunks.length === 1 && url.pathname === '/v1/bookmark/upload_pdf' && hold === url.pathname) {
      assert.ok(chunk.length < bytes.length)
      console.log('Paused PDF body at', chunk.length, 'of', bytes.length, 'bytes')
      await new Promise(resolve => { release = resolve })
    }
  }
  const body = Buffer.concat(chunks)
  if (url.pathname.includes('/bookmark/')) requests.push({ path: url.pathname, query: url.searchParams.get('filename'), body, headers: req.headers })
  if (url.pathname === hold) await new Promise(resolve => { release = resolve })
  const data = url.pathname === '/v1/user/me' ? { userId: 'test', lang: 'en' } :
    url.pathname === '/v1/user/labs' ? { features: [{ key: 'pdf', enabled }] } :
    url.pathname === '/v1/bookmark/upload_pdf' ? { bookmark_id: 123456, bookmark_uid: 'test-uid' } :
    url.pathname === '/v1/bookmark/add_url' ? (rejectUrl ? {} : { bmId: '' }) : []
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify({ code: 200, message: 'ok', data }))
})
let context
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  execFileSync(path.join(root, 'node_modules/.bin/wxt'), ['build', '-c', 'tests/wxt.pdf-test.config.mjs'], {
    cwd: root, stdio: 'inherit', env: { ...process.env, CI: '1', SLAX_ENV: 'development', PUBLIC_BASE_URL: origin, AUTH_BASE_URL: origin,
      SHARE_BASE_URL: 'https://share.invalid', EXTENSIONS_API_BASE_URL: origin, COOKIE_DOMAIN: '127.0.0.1', COOKIE_TOKEN_NAME: 'slax-pdf-test', UNINSTALL_FEEDBACK_URL: `${origin}/uninstall` }
  })
  context = await chromium.launchPersistentContext(path.join(scratch, 'profile'), {
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: process.env.HEADLESS !== '0', chromiumSandbox: true,
    ignoreDefaultArgs: ['--disable-extensions'], args: ['--enable-unsafe-extension-debugging']
  })
  await context.addCookies([{ url: origin, name: 'slax-pdf-test', value: token }])
  const settings = await context.newPage()
  await settings.goto('chrome://extensions')
  await settings.locator('#devMode').click()
  const cdp = await context.browser().newBrowserCDPSession()
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: path.join(root, extensionBuild, 'chrome-mv3') })
  const action = async source => {
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] })
    const targetInfo = targetInfos.find(item => item.url === source.url())
    assert.ok(targetInfo)
    await cdp.send('Extensions.triggerAction', { id, targetId: targetInfo.targetId })
  }
  const nativePopup = async entry => {
    let popupTarget
    for (let i = 0; i < 100 && !popupTarget; i++) {
      popupTarget = (await cdp.send('Target.getTargets')).targetInfos.find(target => target.type === 'page' && target.url.startsWith(`chrome-extension://${id}/${entry}`))
      if (!popupTarget) await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.ok(popupTarget, 'the toolbar action opens its native extension popup')
    // Playwright omits native action popups from context.pages(); inspect the
    // actual browser-created popup target over its own CDP session instead.
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: popupTarget.targetId })
    let commandId = 0
    const popupCommand = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++commandId
      const cleanup = () => { clearTimeout(timer); cdp.off('Target.receivedMessageFromTarget', receive) }
      const receive = event => {
        if (event.sessionId !== sessionId) return
        const response = JSON.parse(event.message)
        if (response.id !== id) return
        cleanup()
        if (response.error) reject(new Error(response.error.message))
        else resolve(response.result)
      }
      const timer = setTimeout(() => { cleanup(); reject(new Error(`Native popup ${method} timed out`)) }, 10_000)
      cdp.on('Target.receivedMessageFromTarget', receive)
      cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch(error => { cleanup(); reject(error) })
    })
    const popupValue = async expression => {
      const result = await popupCommand('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      assert.equal(result.exceptionDetails, undefined)
      return result.result.value
    }
    return { popupCommand, popupValue }
  }
  const waitFor = async (predicate, label) => {
    for (let i = 0; i < 120; i++) {
      if (await predicate()) return
      await new Promise(resolve => setTimeout(resolve, 80))
    }
    assert.fail(label)
  }
  const expectText = async (popup, text) => {
    let actual
    await waitFor(async () => {
      actual = await popup.popupValue('document.body?.innerText || ""')
      return text.test(actual)
    }, String(text)).catch(() => assert.match(actual, text))
  }
  const open = async (source, expected) => {
    await source.bringToFront()
    const before = requests.length
    await action(source)
    const popup = await nativePopup('popup.html')
    await expectText(popup, expected)
    assert.equal(requests.length, before, 'opening the popup does not save')
    return popup
  }
  const close = async popup => {
    await popup.popupValue('setTimeout(() => window.close(), 0); true')
    await waitFor(async () => !(await cdp.send('Target.getTargets')).targetInfos.some(t => t.url.endsWith('/popup.html')), 'native popup closed')
  }
  const saveFromAction = async source => {
    const popup = await open(source, /Save current page|收藏当前网页/)
    await popup.popupValue("document.querySelector('.action-primary').click()")
    return popup
  }
  const resumeSave = async (source, endpoint, result) => {
    const before = context.pages().length
    const initial = requests.length
    pauseBody = true
    hold = endpoint
    const popup = await saveFromAction(source)
    await waitFor(() => !!release, 'fixture received ' + endpoint)
    await expectText(popup, /Saving|收藏中/)
    if (endpoint === '/v1/bookmark/upload_pdf') {
      await waitFor(
        async () => await popup.popupValue("document.querySelector('.page-title')?.textContent") === embeddedTitle,
        'the popup displays the embedded PDF title while uploading'
      )
    }
    assert.equal(await source.locator('slax-reader-modal iframe:visible').count(), 0)
    assert.equal(await source.locator('slax-reader-modal iframe[hidden]').count(), 1)
    assert.equal(await popup.popupValue('document.hasFocus()'), true)
    assert.equal(await popup.popupValue("document.querySelector('.action-inbox').disabled"), false)
    assert.equal(await popup.popupValue("document.querySelector('.pdf-feedback [role=status]').innerText.length > 0"), true)
    await popup.popupCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    assert.ok(await popup.popupValue(`[...document.querySelectorAll('.beam-projection, .dot')].length === 4 &&
      [...document.querySelectorAll('.beam-projection, .dot')].every(el => getComputedStyle(el).animationName === 'none')`))
    await popup.popupCommand('Emulation.setEmulatedMedia', { features: [] })
    const shot = await popup.popupCommand('Page.captureScreenshot')
    await writeFile(path.join(scratch, 'save-' + endpoint.split('/').at(-1) + '.png'), Buffer.from(shot.data, 'base64'))
    await close(popup)
    await settings.bringToFront()
    const restored = await open(source, /Saving|收藏中/)
    assert.equal(await restored.popupValue("document.querySelector('.action-primary').disabled"), true)
    await close(restored)
    await settings.bringToFront()
    pauseBody = false
    hold = ''
    release()
    release = undefined
    await source.locator('slax-reader-modal iframe').waitFor({ state: 'detached', timeout: 10000 })
    const finished = await open(source, result)
    assert.equal(context.pages().length, before)
    assert.equal(requests.length, initial + 1)
    console.log('PASS dismiss and reopen during', endpoint, 'and after completion, exactly one submission')
    return finished
  }
  const worker = context.serviceWorkers().find(item => item.url().startsWith(`chrome-extension://${id}/`)) ?? await context.waitForEvent('serviceworker')
  assert.equal(await worker.evaluate(() => chrome.runtime.getManifest().commands._execute_action.suggested_key.mac), 'Alt+Y')
  const local = await context.newPage()
  await local.goto(pathToFileURL(file).href)
  const saved = await resumeSave(local, '/v1/user/labs', /Open snapshot|打开快照/)
  const upload = requests.find(r => r.path.endsWith('upload_pdf'))
  assert.deepEqual(upload.body, bytes)
  assert.equal(upload.query, 'local 空 格.pdf')
  assert.equal(upload.headers['content-type'], 'application/pdf')
  assert.equal(upload.headers.authorization, 'Bearer ' + token)
  assert.equal(upload.headers['x-client-type'], 'extension')
  assert.equal(await saved.popupValue("document.querySelector('.page-title')?.textContent"), embeddedTitle)
  const reader = context.waitForEvent('page')
  await saved.popupValue("document.querySelector('.action-primary').click()")
  const detail = await reader
  await detail.waitForURL(origin + '/b/test-uid')
  await detail.close()
  await local.reload()
  await close(await resumeSave(local, '/v1/bookmark/upload_pdf', /Open snapshot|打开快照/))
  assert.deepEqual(requests.at(-1).body, bytes)
  console.log('PASS full local body after popup dismissal', bytes.length)
  for (const pathname of ['/document.pdf?download=1', '/download?token=synthetic']) {
    const online = await context.newPage()
    await online.goto(origin + pathname)
    await close(await resumeSave(online, '/v1/bookmark/add_url', /Submitted|链接已提交/))
    assert.equal(JSON.parse(requests.at(-1).body).target_url, origin + pathname)
    bookmark = { status: 'success', readable: true, uuid: 'online-uid' }
    await close(await open(online, /Open snapshot|打开快照/))
    bookmark = { status: 'failed', readable: false, uuid: 'online-uid' }
    await close(await open(online, /Save current page|收藏当前网页/))
    bookmark = null
    await online.close()
  }
  const interrupted = await context.newPage()
  await interrupted.goto(origin + '/document.pdf?interrupted=1')
  await interrupted.locator('slax-reader-modal').evaluate(host => {
    const observer = new MutationObserver(() => {
      const frame = host.shadowRoot.querySelector('iframe[hidden]')
      if (!frame) return
      observer.disconnect()
      frame.remove()
    })
    observer.observe(host.shadowRoot, { childList: true, subtree: true })
  })
  const beforeInterruption = requests.length
  const interruptedPopup = await saveFromAction(interrupted)
  await expectText(interruptedPopup, /Refresh the page|刷新页面/)
  assert.equal(requests.length, beforeInterruption)
  await interruptedPopup.popupValue("document.querySelector('.action-primary').click()")
  await expectText(interruptedPopup, /Submitted|链接已提交/)
  assert.equal(requests.length, beforeInterruption + 1)
  await close(interruptedPopup)
  await interrupted.close()
  console.log('PASS missing executor offers recovery and permits one explicit retry')
  const rejected = await context.newPage()
  await rejected.goto(origin + '/document.pdf?rejected=1')
  rejectUrl = true
  await close(await resumeSave(rejected, '/v1/bookmark/add_url', /uncertain|尚不确定/))
  bookmark = { status: 'success', readable: true, uuid: 'online-uid' }
  await close(await open(rejected, /Open snapshot|打开快照/))
  bookmark = null
  const failure = await open(rejected, /uncertain|尚不确定/)
  rejectUrl = false
  const beforeRetry = requests.length
  await failure.popupValue("document.querySelector('.action-primary').click()")
  await expectText(failure, /Submitted|链接已提交/)
  assert.equal(requests.length, beforeRetry + 1)
  await close(failure)
  await rejected.close()
  console.log('PASS failure while dismissed, late synced result and single explicit retry')
  enabled = false
  await local.reload()
  const blocked = await saveFromAction(local)
  await expectText(blocked, /unavailable for this account|此账号暂不可/)
  await close(blocked)
  assert.equal(requests.filter(r => r.path.endsWith('upload_pdf')).length, 2)
  enabled = true
  const retry = await open(local, /unavailable for this account|此账号暂不可/)
  await retry.popupValue("document.querySelector('.pdf-feedback button').click()")
  await expectText(retry, /Open snapshot|打开快照/)
  await close(retry)
  console.log('PASS Labs rejection survives reopening and explicit retry')
  await local.reload()
  hold = '/v1/user/labs'
  const cancelling = await saveFromAction(local)
  await waitFor(() => !!release, 'pending Labs check')
  await cancelling.popupValue("document.querySelector('.pdf-feedback button').click()")
  await expectText(cancelling, /Cancelled|已取消/)
  hold = ''
  release()
  release = undefined
  await close(cancelling)
  await close(await open(local, /Cancelled|已取消/))
  assert.equal(requests.filter(r => r.path.endsWith('upload_pdf')).length, 3)
  console.log('PASS explicit cancellation before upload and cancelled state on reopen')

  await local.reload()
  hold = '/v1/user/labs'
  const navigating = await saveFromAction(local)
  await waitFor(() => !!release, 'pending check before navigation')
  await close(navigating)
  await local.reload()
  hold = ''
  release()
  release = undefined
  await close(await open(local, /Save current page|收藏当前网页/))
  assert.equal(requests.filter(r => r.path.endsWith('upload_pdf')).length, 3)
  console.log('PASS source replacement cannot inherit or submit the previous operation')

  await local.reload()
  hold = '/v1/user/labs'
  const switching = await saveFromAction(local)
  await waitFor(() => !!release, 'pending check before account change')
  await close(switching)
  const session = value => context.addCookies([{ url: origin, name: 'slax-pdf-test', value }])
  await session('x.' + btoa(JSON.stringify({ id: 'second' })) + '.x')
  await waitFor(async () => await worker.evaluate(async () => !(await chrome.storage.session.get('pdf-save-operations'))['pdf-save-operations']?.length), 'clear previous account')
  hold = ''
  release()
  release = undefined
  await close(await open(local, /Save current page|收藏当前网页/))
  await session(token)
  assert.equal(requests.filter(r => r.path.endsWith('upload_pdf')).length, 3)
  console.log('PASS switching account during checks discards the attempt')
  for (const isLocal of [true, false]) {
    const source = isLocal ? local : await context.newPage()
    if (isLocal) await source.reload()
    else await source.goto(origin + '/document.pdf?lost=1')
    const before = requests.length
    hold = isLocal ? '/v1/bookmark/upload_pdf' : '/v1/bookmark/add_url'
    const popup = await saveFromAction(source)
    await waitFor(() => !!release, 'received submission before frame loss')
    await expectText(popup, /Saving|收藏中/)
    if (isLocal) await close(popup)
    await source.locator('slax-reader-modal iframe[hidden]').evaluate(frame => frame.remove())
    hold = ''
    release()
    release = undefined
    const recovery = isLocal ? await open(source, /uncertain|尚不确定/) : popup
    await expectText(recovery, /uncertain|尚不确定/)
    assert.equal(requests.length, before + 1)
    await recovery.popupValue("document.querySelector('.action-primary').click()")
    await expectText(recovery, isLocal ? /Open snapshot|打开快照/ : /Submitted|链接已提交/)
    assert.equal(requests.length, before + 2)
    await close(recovery)
    if (!isLocal) await source.close()
    console.log('PASS bound executor lost after submission, no replay and one explicit retry', isLocal ? 'local' : 'online')
  }

  await local.reload()
  const beforeReceipt = requests.length
  hold = '/v1/bookmark/upload_pdf'
  const pending = await saveFromAction(local)
  await waitFor(() => !!release, 'received local upload before completion')
  await close(pending)
  const executor = local.frames().find(frame => frame.url().includes('/pdf-save.html?operation='))
  await executor.evaluate(() => {
    // Drop only the two completion messages. Keep the real upload and popup lifecycle.
    const send = chrome.runtime.sendMessage.bind(chrome.runtime)
    window.dropped = 0
    chrome.runtime.sendMessage = (message, ...args) => {
      if (message.method === 'complete' && window.dropped < 2) {
        window.dropped++
        return Promise.reject(new Error('Simulated worker interruption'))
      }
      return send(message, ...args)
    }
  })
  hold = ''
  release()
  release = undefined
  await waitFor(() => executor.evaluate(() => window.dropped === 2), 'two lost completion messages')
  await close(await open(local, /Open snapshot|打开快照/))
  await local.locator('slax-reader-modal iframe').waitFor({ state: 'detached', timeout: 10000 })
  assert.equal(requests.length, beforeReceipt + 1)
  console.log('PASS reopening reconciles a retained local receipt without another upload')
  await local.reload()
  const longFile = path.join(scratch, 'Example '.repeat(16) + '长文件名.pdf')
  await writeFile(longFile, bytes)
  const longPage = await context.newPage()
  await longPage.goto(pathToFileURL(longFile).href)
  const longPopup = await open(longPage, /Save current page|收藏当前网页/)
  assert.ok(await longPopup.popupValue(`innerWidth === 360 && document.documentElement.scrollWidth <= innerWidth &&
    document.querySelector('.page-title').title.endsWith('长文件名.pdf') && !document.body.innerText.includes('file:///')`))
  await close(longPopup)
  await longPage.close()
  console.log('PASS long local filename fits without exposing its path')
  const html = await context.newPage()
  await html.goto(origin + '/html.pdf')
  await html.locator('slax-reader-modal').waitFor({ state: 'attached' })
  const htmlPopup = await saveFromAction(html)
  for (let i = 0; i < 100 && !requests.some(r => r.path === '/v1/bookmark/add'); i++) await new Promise(resolve => setTimeout(resolve, 100))
  assert.ok(requests.some(r => r.path === '/v1/bookmark/add'))
  assert.equal(context.pages().filter(p => p.url().includes('/pdf-save.html')).length, 0)
  console.log('PASS HTML at .pdf path keeps collector')

  await close(htmlPopup)
  await settings.goto(`chrome://extensions/?id=${id}`)
  const fileAccess = settings.locator('#allow-on-file-urls cr-toggle')
  await fileAccess.click()
  await local.bringToFront()
  const waitForFileAccess = async allowed => {
    for (let i = 0; i < 100; i++) {
      const worker = context.serviceWorkers().find(worker => worker.url().startsWith(`chrome-extension://${id}/`))
      const configured = await worker?.evaluate(async ({ source, allowed }) => {
        const tab = (await chrome.tabs.query({})).find(tab => tab.url === source)
        return tab && (await chrome.extension.isAllowedFileSchemeAccess()) === allowed && (await chrome.action.getPopup({ tabId: tab.id })).endsWith('/popup.html')
      }, { source: local.url(), allowed }).catch(() => false)
      if (configured) return
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.fail('file permission and native action configuration settle after extension reload')
  }
  await waitForFileAccess(false)
  const uploadsBeforePermission = requests.filter(r => r.path.endsWith('upload_pdf')).length
  const { popupCommand, popupValue } = await saveFromAction(local)
  let guideShown = false
  for (let i = 0; i < 100 && !guideShown; i++) {
    guideShown = await popupValue(`/Allow access to local PDFs|开启本地 PDF 访问权限/.test(document.querySelector('h1')?.textContent || '') && document.querySelector('.switch-demo')?.getAttribute('role') === 'img' && !!document.querySelector('.switch-demo-track')`)
    if (!guideShown) await new Promise(resolve => setTimeout(resolve, 100))
  }
  const screenshot = await popupCommand('Page.captureScreenshot')
  await writeFile(path.join(scratch, 'native-file-permission-guide.png'), Buffer.from(screenshot.data, 'base64'))
  assert.ok(guideShown, 'the native permission popup renders its instructions and bundled screenshot')
  assert.ok(await popupValue(`innerWidth >= 300 && [...document.querySelectorAll('.page-card button')].every(button => button.getBoundingClientRect().bottom <= innerHeight)`), 'native popup keeps guidance and recovery buttons visible')
  for (const locale of ['en', 'zh']) {
    await popupValue(`(async () => {
      const key = 'slax:account-locale:v1'
      const current = (await chrome.storage.local.get(key))[key]
      await chrome.storage.local.set({ [key]: { ...current, locale: '${locale}', revision: current.revision + 1 } })
    })()`)
    for (let i = 0; i < 100 && !(await popupValue(`document.querySelector('main').lang === '${locale}'`)); i++) await new Promise(resolve => setTimeout(resolve, 50))
    assert.ok(await popupValue(`document.querySelector('main').lang === '${locale}' && document.querySelectorAll('h1').length === 1 && document.querySelectorAll('.permission-guide li').length === 3`))
    assert.ok(await popupValue(`innerHeight <= 600 && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.page-card button')].every(button => button.getBoundingClientRect().bottom <= innerHeight)`), 'localized permission guidance fits the native popup')
    await popupValue(`document.activeElement.blur()`)
    for (let i = 0; i < 3 && !(await popupValue(`document.activeElement === document.querySelector('.action-primary')`)); i++) {
      await popupCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await popupCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    }
    assert.ok(await popupValue(`document.activeElement === document.querySelector('.action-primary') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`), 'settings action has visible keyboard focus')
    await popupValue(`document.activeElement.blur()`)
    const localized = await popupCommand('Page.captureScreenshot')
    await writeFile(path.join(scratch, `native-file-permission-guide-${locale}.png`), Buffer.from(localized.data, 'base64'))
  }
  assert.equal(requests.filter(r => r.path.endsWith('upload_pdf')).length, uploadsBeforePermission)
  const detailsReady = context.waitForEvent('page', { timeout: 10_000 })
  await popupValue(`document.querySelector('.action-primary').click()`)
  const details = await detailsReady
  await details.waitForURL('chrome://extensions/*')
  assert.equal(new URL(details.url()).searchParams.get('id'), id)
  await details.locator('#allow-on-file-urls cr-toggle').click()
  await local.bringToFront()
  await waitForFileAccess(true)
  const granted = await saveFromAction(local)
  await expectText(granted, /Open snapshot|打开快照/)
  assert.equal(requests.filter(r => r.path.endsWith('upload_pdf')).length, uploadsBeforePermission + 1)
  assert.deepEqual(requests.filter(r => r.path.endsWith('upload_pdf')).at(-1).body, bytes)
  console.log('PASS native file-permission action bubble shows screenshot and settings, then reinvocation saves after permission reload')
  console.log('Chrome', context.browser().version())
} finally {
  release?.()
  await context?.close()
  await new Promise(resolve => server.close(resolve))
  await rm(path.join(scratch, 'profile'), { recursive: true, force: true }).catch(() => {})
}
