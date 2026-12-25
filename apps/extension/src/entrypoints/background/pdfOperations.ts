import { MessageTypeAction, PDF_OPERATIONS_KEY, pdfFailures, type PdfFailure, type PdfStage, type ActionPopupBookmark } from '@/config/message'

export { PDF_OPERATIONS_KEY }
export const PDF_OPERATION_TTL = 15 * 60 * 1000
export type PdfOperation = {
  id: string
  sourceTabId: number
  sourceUrl: string
  surface: 'inline' | 'action' | 'toolbar'
  account?: string
  stage?: PdfStage
  uid?: string
  title?: string
  cancelRequested?: boolean
  pageFrameId?: number
  bindingFrameId?: number
  bindingToken?: string
  expires: number
  invalid?: boolean
  owner?: string
  state: 'ready' | 'busy' | 'submitted' | 'saved' | 'queued'
}

function exactPdfDocument(sender: Browser.runtime.MessageSender, operation?: PdfOperation): boolean {
  try {
    const actual = new URL(sender.url || '')
    const expected = new URL(browser.runtime.getURL('/pdf-save.html'))
    return sender.id === browser.runtime.id && actual.protocol === expected.protocol && actual.host === expected.host &&
      actual.pathname === expected.pathname && (operation ? actual.searchParams.get('operation') === operation.id ||
        operation.surface === 'action' && !actual.search : !actual.search)
  } catch { return false }
}
export function trustedPdfAction(sender: Browser.runtime.MessageSender): boolean {
  return exactPdfDocument(sender) && !sender.tab && (sender.frameId == null || sender.frameId === 0)
}
export function trustedPdfPage(sender: Browser.runtime.MessageSender, operation: PdfOperation): boolean {
  if (!exactPdfDocument(sender, operation)) return false
  return operation.surface === 'action' ? !sender.tab && (sender.frameId == null || sender.frameId === 0) :
    sender.tab?.id === operation.sourceTabId && sender.frameId === operation.pageFrameId && operation.pageFrameId != null
}

let transition: Promise<unknown> = Promise.resolve()
function serialized<T>(action: () => Promise<T>): Promise<T> {
  const next = transition.then(action, action)
  transition = next.catch(() => {})
  return next
}
async function read(): Promise<PdfOperation[]> {
  const stored = (await browser.storage.session.get(PDF_OPERATIONS_KEY))[PDF_OPERATIONS_KEY]
  return (Array.isArray(stored) ? stored : []).filter((item: PdfOperation) => item.expires > Date.now()).slice(-20)
}
async function write(operations: PdfOperation[]) {
  await browser.storage.session.set({ [PDF_OPERATIONS_KEY]: operations.slice(-20) })
}
function active(item: PdfOperation) {
  return item.stage === 'preparing' || item.stage === 'reading' || item.stage === 'uploading'
}

// Only check the bound executor on demand. An absent frame cannot consume a cancellation.
async function reconcilePdf(item: PdfOperation) {
  if (item.surface !== 'toolbar' || item.pageFrameId == null || !active(item)) return item
  const response = await browser.tabs.sendMessage(item.sourceTabId, {
    target: 'pdf-save', method: 'reconcile', operation: item.id
  }, { frameId: item.pageFrameId }).catch(() => undefined)
  if (response?.ready) return item
  return serialized(async () => {
    const operations = await read()
    const current = operations.find(op => op.id === item.id && !op.invalid)
    if (!current || !active(current) || current.pageFrameId !== item.pageFrameId) return current
    current.stage = current.state === 'submitted' ? 'failed' : 'injection'
    delete current.pageFrameId
    await write(operations)
    return current
  })
}

async function findPdf(tabId: number, url: string, account: string) {
  return (await read()).find(op => !op.invalid && op.sourceTabId === tabId && op.sourceUrl === url && op.account === account)
}

export async function hasPdfOperation(tabId: number, url: string, account: string): Promise<boolean> {
  return !!(await findPdf(tabId, url, account))
}

export async function pdfBookmark(tabId: number, url: string, account: string | null): Promise<ActionPopupBookmark | undefined> {
  if (!account) return
  const receipt = await findPdf(tabId, url, account)
  if (!receipt) return
  const item = await reconcilePdf(receipt)
  if (item?.state === 'saved' && item.uid) return { state: 'readable', id: item.uid, title: item.title }
  if (item?.stage) return { state: 'pdf', stage: item.stage, operation: item.id, title: item.title }
}

export function cancelPdf(tabId: number, url: string, account: string | null, id: string) {
  return serialized(async () => {
    const operations = await read()
    const item = operations.find(op => op.id === id && op.sourceTabId === tabId && op.sourceUrl === url && op.account === account)
    if (!account || !item || item.invalid || !active(item)) return false
    item.cancelRequested = true
    await write(operations)
    return true
  })
}

async function prepare(tab: Browser.tabs.Tab, surface: PdfOperation['surface'], account?: string, failure?: PdfFailure): Promise<PdfOperation | undefined> {
  if (tab.id == null) return
  const current = await browser.tabs.get(tab.id)
  if (current.url !== tab.url) return
  const operations = await read()
  const existing = operations.find(item => !item.invalid && item.sourceTabId === tab.id && item.sourceUrl === tab.url &&
    item.account === account)
  if (existing && (active(existing) || (surface !== 'toolbar' && existing.surface === surface))) return existing
  if (existing?.state === 'saved' && existing.uid && tab.url?.startsWith('file:') && surface !== 'action') {
    if (surface === 'inline') {
      existing.surface = 'inline'
      delete existing.owner
      delete existing.pageFrameId
      await write(operations)
    }
    return existing
  }
  const operation: PdfOperation = {
    id: crypto.randomUUID(), sourceTabId: tab.id, sourceUrl: tab.url || '', surface,
    expires: Date.now() + PDF_OPERATION_TTL, state: 'ready',
    ...(account && { account, stage: failure ?? 'preparing' })
  }
  await write([...operations.filter(item => item.sourceTabId !== tab.id || item.sourceUrl !== tab.url), operation])
  return operation
}
export function openPdfSave(
  tab: Browser.tabs.Tab,
  { account, toolbar = false, failure }: { account?: string; toolbar?: boolean; failure?: PdfFailure } = {}
): Promise<void> {
  return serialized(async () => {
    if (toolbar && !account) throw new Error('Cannot identify the current PDF account')
    const operation = await prepare(tab, toolbar ? 'toolbar' : 'inline', account, failure)
    if (!operation || failure || operation.pageFrameId != null || (toolbar && operation.state === 'saved')) return
    try {
      const response = await browser.tabs.sendMessage(operation.sourceTabId, {
        action: MessageTypeAction.ShowPdfCollectPopup, operation: operation.id, hidden: operation.surface === 'toolbar'
      }, { frameId: 0 })
      if (!response?.ready) throw new Error('PDF frame unavailable')
    } catch (error) {
      if (toolbar) {
        const operations = await read()
        await write(operations.map(item => item.id === operation.id ? { ...item, stage: 'injection' } : item))
        return
      }
      if (operation.state !== 'saved') await write((await read()).filter(item => item.id !== operation.id))
      throw error
    }
  })
}
export function initializePdfAction(tab: Browser.tabs.Tab): Promise<Record<string, unknown>> {
  return serialized(async () => {
    const operation = await prepare(tab, 'action')
    return operation ? { ok: true, operation: operation.id } : { error: 'source' }
  })
}
export async function openPdfAction(tab: Browser.tabs.Tab): Promise<void> {
  const action = browser.action as typeof browser.action & { openPopup?: (options?: { windowId?: number }) => Promise<void> }
  if (!action.openPopup) return
  const operation = await serialized(() => prepare(tab, 'action'))
  if (!operation) return
  await action.setPopup({ tabId: operation.sourceTabId, popup: browser.runtime.getURL('/pdf-save.html') + '?operation=' + operation.id })
  try {
    await action.openPopup(tab.windowId == null ? undefined : { windowId: tab.windowId })
  } finally {
    await action.setPopup({ tabId: operation.sourceTabId, popup: browser.runtime.getURL('/popup.html') })
  }
}
async function closePdfSurface(operation: PdfOperation) {
  if (operation.surface === 'action') return
  await browser.tabs.sendMessage(operation.sourceTabId, {
    action: MessageTypeAction.PdfCollectSurfaceUpdate, operation: operation.id, method: 'close'
  }, { frameId: 0 }).catch(() => {})
}
export function clearPdfAccount() {
  return serialized(async () => {
    const operations = await read()
    await write(operations.filter(item => !item.account))
    await Promise.all(operations.filter(item => item.account && (item.surface === 'inline' || active(item))).map(closePdfSurface))
  })
}

export function invalidatePdfSource(tabId: number, removed = false): Promise<void> {
  return serialized(async () => {
    const operations = await read()
    await write(operations.filter(item => !removed || item.sourceTabId !== tabId).map(item =>
      item.sourceTabId === tabId ? { ...item, invalid: true } : item))
  })
}
export function pdfOperationMessage(message: Record<string, unknown>, sender: Browser.runtime.MessageSender, account?: string | null): Promise<Record<string, unknown>> {
  return serialized(async () => {
    if (!['identify', 'bind', 'bind-timeout', 'bound', 'claim', 'check', 'begin', 'submit', 'release', 'complete', 'reading', 'retry', 'resize', 'close'].includes(String(message.method)) ||
      typeof message.operation !== 'string' || typeof message.owner !== 'string' || !message.owner || message.owner.length > 100 ||
      Object.keys(message).some(key => !['target', 'method', 'owner', 'operation', 'result', 'frameId', 'token', 'height', 'uid', 'title'].includes(key))) return { error: 'source' }
    const operations = await read()
    const operation = operations.find(item => item.id === message.operation)
    if (!operation || (operation.surface === 'toolbar' && !active(operation) && !operation.owner)) return { error: 'source' }
    if (message.method === 'bind' || message.method === 'bind-timeout') {
      const source = await browser.tabs.get(operation.sourceTabId).catch(() => null)
      if (operation.invalid || source?.url !== operation.sourceUrl || sender.id !== browser.runtime.id || sender.frameId !== 0 ||
        sender.tab?.id !== operation.sourceTabId || sender.url !== operation.sourceUrl || operation.surface === 'action') return { error: 'source' }
      if (message.method === 'bind-timeout') {
        if (operation.surface !== 'toolbar' || operation.pageFrameId != null) return { error: 'source' }
        operation.stage = operation.cancelRequested ? 'cancelled' : 'injection'
        await write(operations)
        await closePdfSurface(operation)
        return { ok: true }
      }
      if (message.frameId !== operation.bindingFrameId || message.token !== operation.bindingToken || !operation.bindingToken) return { error: 'source' }
      operation.pageFrameId = operation.bindingFrameId
      delete operation.bindingFrameId
      delete operation.bindingToken
      await write(operations)
      return { ok: true }
    }
    if (message.method === 'identify') {
      const source = await browser.tabs.get(operation.sourceTabId).catch(() => null)
      if (operation.invalid || source?.url !== operation.sourceUrl || operation.surface === 'action' || !exactPdfDocument(sender, operation) ||
        sender.tab?.id !== operation.sourceTabId || sender.frameId == null || sender.frameId <= 0) return { error: 'source' }
      if (operation.pageFrameId === sender.frameId) return { ok: true, bound: true }
      operation.bindingFrameId = sender.frameId
      operation.bindingToken = crypto.randomUUID()
      await write(operations)
      return { ok: true, bound: false, frameId: sender.frameId, token: operation.bindingToken }
    }
    if (!trustedPdfPage(sender, operation)) return { error: message.method === 'bound' ? 'pending' : 'source' }
    if (message.method === 'bound') return { ok: true }
    if (message.method === 'complete') {
      if (operation.owner !== message.owner || operation.invalid || (operation.account && operation.account !== account)) return { error: 'source' }
      if (message.result === 'saved' || message.result === 'queued') {
        if (operation.state !== 'submitted' && operation.state !== message.result) return { error: 'source' }
        if (message.result === 'saved') {
          if (typeof message.uid !== 'string' || !message.uid.trim()) return { error: 'source' }
          operation.uid = message.uid
          operation.stage = undefined
        } else operation.stage = 'queued'
        operation.state = message.result
      } else {
        if (!pdfFailures.includes(message.result as PdfFailure) || ['saved', 'queued'].includes(operation.state)) return { error: 'source' }
        operation.stage = message.result as PdfFailure
        delete operation.cancelRequested
      }
      if (typeof message.title === 'string') operation.title = message.title
      await write(operations)
      if (operation.surface === 'toolbar') await closePdfSurface(operation)
      return { ok: true }
    }
    if (message.method === 'resize' || message.method === 'close') {
      if (operation.owner !== message.owner) return { error: 'source' }
      if (message.method === 'close') {
        await closePdfSurface(operation)
        if (operation.surface !== 'toolbar') {
          delete operation.pageFrameId
          const accepted = operation.state === 'saved' || operation.state === 'queued'
          await write(accepted ? operations : operations.filter(item => item !== operation))
        }
      } else {
        if (typeof message.height !== 'number' || !Number.isFinite(message.height)) return { error: 'source' }
        if (operation.surface === 'inline') await browser.tabs.sendMessage(operation.sourceTabId, {
          action: MessageTypeAction.PdfCollectSurfaceUpdate, operation: operation.id, method: 'resize',
          height: Math.max(80, Math.min(1200, message.height))
        }, { frameId: 0 }).catch(() => {})
      }
      return { ok: true }
    }
    const source = await browser.tabs.get(operation.sourceTabId).catch(() => null)
    if (operation.invalid || source?.url !== operation.sourceUrl) return { error: 'source' }
    if (operation.account && operation.account !== account) return { error: 'source' }
    const autoStart = message.method === 'claim' && !operation.owner && operation.state === 'ready'
    if (message.method === 'claim') {
      if (account) operation.account = account
      if (operation.owner !== message.owner) {
        operation.owner = message.owner
        if (operation.state === 'busy') operation.state = 'ready'
      }
    } else if (operation.owner !== message.owner) return { error: 'source' }
    if (operation.cancelRequested && ['check', 'begin', 'submit', 'reading'].includes(String(message.method))) return { ok: true, cancelled: true }
    if (message.method === 'check') return { ok: true }
    if (message.method === 'reading') {
      if (operation.state !== 'busy') return { error: 'source' }
      operation.stage = 'reading'
    }
    if (message.method === 'retry' && operation.state === 'submitted') operation.state = 'ready'
    if (message.method === 'begin') {
      if (operation.state !== 'ready') return { error: 'busy' }
      operation.state = 'busy'
      operation.stage = 'preparing'
      delete operation.cancelRequested
    }
    if (message.method === 'submit') {
      if (operation.state !== 'busy') return { error: 'busy' }
      operation.state = 'submitted'
      operation.stage = 'uploading'
      if (typeof message.title === 'string') operation.title = message.title
    }
    if (message.method === 'release' && operation.state === 'busy') operation.state = 'ready'
    await write(operations)
    return { ok: true, sourceUrl: operation.sourceUrl, state: operation.state, autoStart, surface: operation.surface, uid: operation.uid, title: operation.title }
  })
}
