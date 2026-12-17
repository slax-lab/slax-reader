import { beforeEach, afterEach, expect, test, vi } from 'vitest'
import { File } from 'node:buffer'
import { pdfBasename, readLocalPdf, validatePdfFile } from '../src/utils/pdfFile'
import { PDF_MAX_BYTES } from '@slax-reader/contracts/pdf'
import { cancelPdf, clearPdfAccount, pdfBookmark, openPdfSave, pdfOperationMessage, invalidatePdfSource, PDF_OPERATIONS_KEY } from '../src/entrypoints/background/pdfOperations'

let stored: Record<string, any>
const source = { id: 1, url: 'file:///private/test.pdf', status: 'complete' }
beforeEach(() => {
  stored = {}
  vi.stubGlobal('File', File)
  vi.stubGlobal('browser', {
    runtime: { id: 'test', getURL: (p: string) => `chrome-extension://test${p}` },
    tabs: { get: vi.fn(async () => source), sendMessage: vi.fn(async () => ({ ready: true })) },
    windows: { create: vi.fn(async () => ({ id: 3, tabs: [{ id: 2 }] })), update: vi.fn(async () => ({})), remove: vi.fn() },
    storage: { session: { get: vi.fn(async () => stored), set: vi.fn(async value => Object.assign(stored, structuredClone(value))) } }
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
const current = () => stored[PDF_OPERATIONS_KEY][0]
const sender = () => ({ id: 'test', frameId: 2, tab: { id: 1 }, url: `chrome-extension://test/pdf-save.html?operation=${current().id}` })
const call = (method: string, extra = {}, from = sender()) => pdfOperationMessage({ method, owner: 'page', operation: current().id, ...extra }, from as any)

const bind = async () => {
  const identity = await call('identify')
  expect(identity.ok).toBe(true)
  expect(await call('bind', { frameId: identity.frameId, token: identity.token }, { id: 'test', frameId: 0, tab: { id: 1 }, url: source.url } as any)).toEqual({ ok: true })
}

test('repeated actions reuse one source operation without creating windows or tabs', async () => {
  await Promise.all([openPdfSave(source as any), openPdfSave(source as any), openPdfSave(source as any)])
  expect(browser.windows.create).not.toHaveBeenCalled()
  expect(browser.tabs.sendMessage).toHaveBeenCalledTimes(3)
  expect(new Set(vi.mocked(browser.tabs.sendMessage).mock.calls.map(([, message]: any) => message.operation)).size).toBe(1)
  expect(Object.keys(current()).sort()).toEqual(['expires', 'id', 'sourceTabId', 'sourceUrl', 'state', 'surface'])
})

test('only the isolated source controller can bind the actual PDF iframe', async () => {
  await openPdfSave(source as any)
  expect(await call('claim')).toEqual({ error: 'source' })
  const identity = await call('identify')
  expect(await call('bind', { frameId: identity.frameId, token: identity.token })).toEqual({ error: 'source' })
  expect(await call('bind', { frameId: identity.frameId, token: 'forged' }, { id: 'test', frameId: 0, tab: { id: 1 }, url: source.url } as any)).toEqual({ error: 'source' })
  await bind()
  for (const replacement of [
    { url: 'https://example.org' }, { url: `chrome-extension://test/pdf-save.html.evil?operation=${current().id}` },
    { id: 'other' }, { tab: { id: 3 } }, { frameId: 3 }, { frameId: 0 }
  ]) expect(await call('claim', {}, { ...sender(), ...replacement } as any)).toEqual({ error: 'source' })
  expect((await call('claim')).ok).toBe(true)
  expect((await call('begin')).ok).toBe(true)
  expect(await call('begin')).toEqual({ error: 'busy' })
  expect((await call('submit')).ok).toBe(true)
  expect((await call('complete', { result: 'saved', uid: 'reader' })).ok).toBe(true)
})

test('source navigation stops submission without applying results to a replacement page', async () => {
  await openPdfSave(source as any)
  await bind()
  await call('claim')
  await call('begin')
  await invalidatePdfSource(1)
  expect(await call('submit')).toEqual({ error: 'source' })
})

test('expired operations and closed sources release session metadata', async () => {
  await openPdfSave(source as any)
  current().expires = 0
  expect(await call('claim')).toEqual({ error: 'source' })
  await openPdfSave(source as any)
  expect(stored[PDF_OPERATIONS_KEY]).toHaveLength(1)
  await invalidatePdfSource(1, true)
  expect(stored[PDF_OPERATIONS_KEY]).toEqual([])
})

test('malformed protocol and uncertain submission require explicit retry', async () => {
  await openPdfSave(source as any)
  await bind()
  expect(await call('fetch', { url: 'file:///other' })).toEqual({ error: 'source' })
  expect(await call('claim', { owner: '' })).toEqual({ error: 'source' })
  await call('claim')
  const expires = current().expires
  await call('begin')
  await call('submit')
  expect(await call('complete', { result: 'anything' })).toEqual({ error: 'source' })
  await call('release')
  expect(current().state).toBe('submitted')
  await call('claim', { owner: 'reload' })
  expect(current().state).toBe('submitted')
  expect(await call('begin', { owner: 'reload' })).toEqual({ error: 'busy' })
  await call('retry', { owner: 'reload' })
  expect((await call('begin', { owner: 'reload' })).ok).toBe(true)
  expect(current().expires).toBe(expires)
})

test('cancels oversized advertised response without consuming bytes', async () => {
  const cancel = vi.fn()
  const stream = new ReadableStream({ cancel })
  vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { headers: { 'Content-Length': String(PDF_MAX_BYTES + 1) } })))
  await expect(readLocalPdf('file:///a.pdf', new AbortController().signal)).rejects.toThrow('size')
  expect(cancel).toHaveBeenCalledOnce()
})

test('keeps basename only, decoded Unicode and safe fallback', () => {
  expect(pdfBasename('file:///private/my%20%E6%96%87.pdf#page=2', true)).toBe('my 文.pdf')
  expect(pdfBasename('C:\\private\\file.pdf')).toBe('file.pdf')
  expect(pdfBasename('file:///private/%2F%00', true)).toBe('document.pdf')
  expect(pdfBasename('x'.repeat(300))).toHaveLength(200)
})

test('validates size inclusive boundary and bounded signature prefix', async () => {
  const valid = new File(['%PDF-1.7\n'], 'sample.pdf') as any
  expect((await validatePdfFile(valid)).type).toBe('application/pdf')
  await expect(validatePdfFile(new File([], 'empty.pdf') as any)).rejects.toThrow('size')
  await expect(validatePdfFile(new File(['html'], 'fake.pdf') as any)).rejects.toThrow('invalid')
  await expect(validatePdfFile(new File([' '.repeat(1024), '%PDF-'], 'late.pdf') as any)).rejects.toThrow('invalid')
  const boundary = new File(['%PDF-', new Uint8Array(PDF_MAX_BYTES - 5)], 'big.pdf') as any
  expect((await validatePdfFile(boundary)).size).toBe(PDF_MAX_BYTES)
  await expect(validatePdfFile(new File([boundary, 'x'], 'large.pdf') as any)).rejects.toThrow('size')
})

test('bounded file stream preserves raw bytes and cancels failed readers', async () => {
  const bytes = new TextEncoder().encode('%PDF-1.7\ncontent')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(bytes, { headers: { 'Content-Length': String(bytes.length) } })))
  const file = await readLocalPdf('file:///private/a%20b.pdf#page=2', new AbortController().signal)
  expect(await file.text()).toBe('%PDF-1.7\ncontent')
  expect(file.name).toBe('a b.pdf')
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('file:///private/a%20b.pdf')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(bytes, { headers: { 'Content-Length': String(PDF_MAX_BYTES + 1) } })))
  await expect(readLocalPdf('file:///a.pdf', new AbortController().signal)).rejects.toThrow('size')
  await expect(readLocalPdf('https://example.org/file.pdf', new AbortController().signal)).rejects.toThrow('source')
})

test('only a newly claimed operation may automatically start saving', async () => {
  await openPdfSave(source as any)
  await bind()
  expect((await call('claim')).autoStart).toBe(true)
  expect((await call('claim')).autoStart).toBe(false)
  await call('begin')
  expect((await call('claim', { owner: 'reloaded' })).autoStart).toBe(false)
})

test.each([true, false])('receipts stay scoped after the initiating surface closes (toolbar=%s)', async toolbar => {
  await openPdfSave(source as any, { account: 'account', toolbar })
  const id = current().id
  await openPdfSave(source as any, { account: 'account', toolbar: !toolbar })
  expect(current().id).toBe(id)
  expect(current().surface).toBe(toolbar ? 'toolbar' : 'inline')
  await bind()
  const send = (method: string, extra = {}) => pdfOperationMessage({ operation: id, method, owner: 'page', ...extra }, sender() as any, 'account')
  expect(await call('claim')).toEqual({ error: 'source' })
  await send('claim')
  await send('begin')
  await send('submit')
  expect(await send('complete', { owner: 'other', result: 'queued' })).toEqual({ error: 'source' })
  expect(await send('complete', { result: 'saved', uid: 'reader' })).toEqual({ ok: true })
  if (toolbar) expect(browser.tabs.sendMessage).toHaveBeenLastCalledWith(1, expect.objectContaining({ method: 'close' }), { frameId: 0 })
  else await send('close')
  vi.mocked(browser.storage.session.set).mockClear()
  expect(await pdfBookmark(1, source.url, 'account')).toMatchObject({ state: 'readable', id: 'reader' })
  expect(await pdfBookmark(1, source.url, 'other')).toBeUndefined()
  expect(browser.storage.session.set).not.toHaveBeenCalled()
  const expiry = current().expires
  await openPdfSave(source as any, { account: 'account' })
  expect(browser.tabs.sendMessage).toHaveBeenLastCalledWith(1, expect.objectContaining({ hidden: false }), { frameId: 0 })
  await bind()
  expect(await send('claim', { owner: 'next' })).toMatchObject({ autoStart: false, state: 'saved', uid: 'reader' })
  expect(current().expires).toBe(expiry)
  expect(await send('begin', { owner: 'next' })).toEqual({ error: 'busy' })
  await invalidatePdfSource(1)
  expect(await pdfBookmark(1, source.url, 'account')).toBeUndefined()
})

test('only the matching active operation can be cancelled', async () => {
  await openPdfSave(source as any, { account: 'account', toolbar: true })
  await bind()
  const id = current().id
  const send = (method: string) => pdfOperationMessage({ operation: id, method, owner: 'page' }, sender() as any, 'account')
  await send('claim')
  await send('begin')
  expect(await cancelPdf(1, source.url, 'other', id)).toBe(false)
  expect(await cancelPdf(2, source.url, 'account', id)).toBe(false)
  expect(await cancelPdf(1, source.url, 'account', id)).toBe(true)
  expect(await send('submit')).toMatchObject({ cancelled: true })
  current().expires = 0
  expect(await pdfBookmark(1, source.url, 'account')).toBeUndefined()
})

test('sign-in preserves a signed-out overlay for explicit retry, then scopes it to the account', async () => {
  await openPdfSave(source as any)
  await bind()
  await call('claim')
  await call('complete', { result: 'login' })
  await clearPdfAccount()
  const operation = current().id
  const retry = await pdfOperationMessage({ method: 'claim', owner: 'page', operation }, sender() as any, 'account')
  expect(retry).toMatchObject({ ok: true, autoStart: false, sourceUrl: source.url })
  expect(current().account).toBe('account')
  await clearPdfAccount()
  expect(current()).toBeUndefined()
  expect(browser.tabs.sendMessage).toHaveBeenLastCalledWith(1, expect.objectContaining({ operation, method: 'close' }), { frameId: 0 })
})

test('only the source controller can report a missing toolbar executor and allow retry', async () => {
  await openPdfSave(source as any, { toolbar: true, account: 'account' })
  const id = current().id
  const controller = { id: 'test', frameId: 0, tab: { id: 1 }, url: source.url }
  expect(await call('bind-timeout')).toEqual({ error: 'source' })
  expect(await call('bind-timeout', {}, controller)).toEqual({ ok: true })
  expect(await pdfBookmark(1, source.url, 'account')).toMatchObject({ stage: 'injection' })
  expect(await call('identify')).toEqual({ error: 'source' })
  await openPdfSave(source as any, { toolbar: true, account: 'account' })
  expect(current().id).not.toBe(id)
  await bind()
  expect(await call('bind-timeout', {}, controller)).toEqual({ error: 'source' })
  expect(current().stage).toBe('preparing')
})

test('a missing bound executor ends progress without replay and a later retry starts fresh', async () => {
  await openPdfSave(source as any, { account: 'account', toolbar: true })
  const operation = current().id
  await bind()
  const send = (method: string) => pdfOperationMessage({ method, operation, owner: 'page' }, sender() as any, 'account')
  await send('claim')
  await send('begin')
  await send('submit')
  vi.mocked(browser.storage.session.set).mockClear()
  expect(await pdfBookmark(1, source.url, 'account')).toMatchObject({ stage: 'uploading', operation })
  expect(browser.storage.session.set).not.toHaveBeenCalled()
  vi.mocked(browser.tabs.sendMessage).mockRejectedValueOnce(new Error('Could not establish connection. Receiving end does not exist.'))
  expect(await pdfBookmark(1, source.url, 'account')).toMatchObject({ stage: 'failed', operation })
  expect(browser.tabs.sendMessage).toHaveBeenLastCalledWith(1, expect.objectContaining({ operation }), { frameId: 2 })
  expect(await cancelPdf(1, source.url, 'account', operation)).toBe(false)
  await openPdfSave(source as any, { account: 'account', toolbar: true })
  expect(current().id).not.toBe(operation)
  expect(current().stage).toBe('preparing')
})
