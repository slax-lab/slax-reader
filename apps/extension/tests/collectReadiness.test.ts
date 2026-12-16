import { MessageTypeAction } from '../src/config/message'

import { BrowserService } from '../src/entrypoints/background/browserService'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

let stored: Record<string, unknown>
const sendMessage = vi.fn()
const getTab = vi.fn<() => Promise<typeof tab>>()
const allowed = vi.fn<() => Promise<boolean>>()
const auth = { checkLogin: vi.fn().mockResolvedValue(true) }
const tab = { id: 12, url: 'https://www.youtube.com/watch?v=aircAruvnKk' }
const resume = { id: 'pending-id', url: tab.url }

beforeEach(async () => {
  stored = {}
  sendMessage.mockReset()
  getTab.mockResolvedValue(tab)
  allowed.mockResolvedValue(true)
  auth.checkLogin.mockResolvedValue(true)
  vi.stubGlobal('analytics', { track: vi.fn() })
  vi.stubGlobal('browser', {
    runtime: { id: 'test', getURL: (path: string) => `chrome-extension://test${path}` },
    tabs: { sendMessage, get: getTab, create: vi.fn(async () => ({ id: 13 })), update: vi.fn() },
    action: { setPopup: vi.fn(), openPopup: vi.fn() },
    extension: { isAllowedFileSchemeAccess: allowed },
    scripting: { executeScript: vi.fn(async () => []) },
    windows: { create: vi.fn(async () => ({ id: 14, tabs: [{ id: 13 }] })), update: vi.fn() },
    storage: { session: {
      get: vi.fn(async () => stored),
      set: vi.fn(async value => { Object.assign(stored, value) }),
      remove: vi.fn(async key => { delete stored[key] })
    } }
  })
  await BrowserService.resetContentScripts()
  vi.useFakeTimers()
})

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('collector readiness after SPA navigation / service worker restart', () => {
  test('opens the panel after a live content-script acknowledgement without another ready event', async () => {
    sendMessage.mockImplementation(async (_id, message) => message.action === MessageTypeAction.ContentScriptReady ? { ready: true } : undefined)
    await BrowserService.markContentScriptReady(tab.id)
    await BrowserService.clearContentScript(tab.id)
    await BrowserService.openCollectPopup(tab as any, 'open_collect', auth)
    expect(sendMessage).toHaveBeenLastCalledWith(tab.id, { action: MessageTypeAction.ShowCollectPopup })
  })

  test('an unrelated listener returning undefined is not proof the collector is ready', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    sendMessage.mockResolvedValue(undefined)
    const opening = BrowserService.openCollectPopup(tab as any, 'open_collect', auth)
    await vi.runAllTimersAsync()
    await opening
    expect(sendMessage).toHaveBeenCalledTimes(2)
    expect(browser.scripting.executeScript).toHaveBeenCalledOnce()
    expect(browser.windows.create).not.toHaveBeenCalled()
    expect(browser.action.openPopup).toHaveBeenCalledOnce()
    expect(warn).not.toHaveBeenCalled()
  })

  test('a new ready announcement unblocks an in-flight command', async () => {
    sendMessage.mockRejectedValue(new Error('no receiver yet'))
    const opening = BrowserService.openCollectPopup(tab as any, 'open_collect', auth)
    await vi.advanceTimersByTimeAsync(100)
    sendMessage.mockResolvedValue(undefined)
    await BrowserService.markContentScriptReady(tab.id)
    await opening
    expect(sendMessage).toHaveBeenLastCalledWith(tab.id, { action: MessageTypeAction.ShowCollectPopup })
  })

  test('a logged-out session never sends a collect command', async () => {
    auth.checkLogin.mockResolvedValue(false)
    await BrowserService.markContentScriptReady(tab.id)
    await BrowserService.openCollectPopup(tab as any, 'open_collect', auth)
    expect(sendMessage).toHaveBeenCalledWith(tab.id, { action: MessageTypeAction.ContentScriptReady })
    expect(sendMessage).not.toHaveBeenCalledWith(tab.id, { action: MessageTypeAction.ShowCollectPopup })
  })

  test('toolbar collection waits for the HTML submission acknowledgement', async () => {
    sendMessage.mockImplementation(async (_id, message) => message.action === MessageTypeAction.ContentScriptReady ? { ready: true, kind: 'html' } : { accepted: true })
    await BrowserService.markContentScriptReady(tab.id)
    await expect(BrowserService.openCollectPopup(tab as Browser.tabs.Tab, 'open_collect', auth, { toolbar: true })).resolves.toEqual({ accepted: true })
    expect(sendMessage).toHaveBeenLastCalledWith(tab.id, { action: MessageTypeAction.SaveFromActionPopup, url: tab.url }, { frameId: 0 })
  })

  test('a resumed collection sends the expected URL only to the original top frame', async () => {
    sendMessage.mockResolvedValue({ ready: true, kind: 'html' })
    await BrowserService.markContentScriptReady(tab.id)
    await BrowserService.openCollectPopup(tab as any, 'open_collect', auth, { resume })
    expect(sendMessage).toHaveBeenLastCalledWith(tab.id, { action: MessageTypeAction.ShowCollectPopup, resume }, { frameId: 0 })
  })

  test('a resumed collection skips a replacement page or a URL now serving a PDF', async () => {
    sendMessage.mockResolvedValue({ ready: true, kind: 'pdf' })
    await BrowserService.markContentScriptReady(tab.id)
    await BrowserService.openCollectPopup({ ...tab, url: 'https://example.test/other' } as any, 'open_collect', auth, { resume })
    expect(sendMessage).not.toHaveBeenCalled()
    await BrowserService.openCollectPopup(tab as any, 'open_collect', auth, { resume })
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(tab.id, { action: MessageTypeAction.ContentScriptReady })
  })
})


test('PDF readiness uses the in-page surface and never creates a window', async () => {
  sendMessage.mockImplementation(async (_id, message) => message.action === MessageTypeAction.ContentScriptReady ? { ready: true, kind: 'pdf' } : { ready: true })
  await BrowserService.markContentScriptReady(tab.id)
  await BrowserService.openCollectPopup(tab as any, 'open_collect', auth)
  expect(sendMessage).toHaveBeenLastCalledWith(tab.id, expect.objectContaining({ action: MessageTypeAction.ShowPdfCollectPopup, hidden: false }), { frameId: 0 })
  expect(browser.windows.create).not.toHaveBeenCalled()
  expect(browser.action.openPopup).not.toHaveBeenCalled()
})

test('toolbar saves use a hidden frame only for confirmed PDF sources', async () => {
  sendMessage.mockImplementation(async (_id, message) => message.action === MessageTypeAction.ContentScriptReady ? { ready: true, kind: 'pdf' } : { ready: true })
  await BrowserService.markContentScriptReady(tab.id)
  await BrowserService.openCollectPopup(tab as any, 'open_collect', auth, { toolbar: true, account: 'test' })
  expect(sendMessage).toHaveBeenLastCalledWith(tab.id, expect.objectContaining({ action: MessageTypeAction.ShowPdfCollectPopup, hidden: true }), { frameId: 0 })
  const file = { ...tab, url: 'file:///test.pdf' }
  allowed.mockResolvedValue(false)
  getTab.mockResolvedValue(file)
  await BrowserService.openCollectPopup(file as any, 'open_collect', auth, { toolbar: true, account: 'test' })
  expect(stored['pdf-save-operations']).toContainEqual(expect.objectContaining({ stage: 'permission', surface: 'toolbar' }))
})

test('a missing PDF frame returns recovery instead of leaving the card busy', async () => {
  sendMessage.mockImplementation(async (_id, message) => message.action === MessageTypeAction.ContentScriptReady ? { ready: true, kind: 'pdf' } : undefined)
  await BrowserService.markContentScriptReady(tab.id)
  await BrowserService.openCollectPopup(tab as Browser.tabs.Tab, 'open_collect', auth, { toolbar: true, account: 'test' })
  expect(stored['pdf-save-operations']).toMatchObject([{ stage: 'injection' }])
  expect(browser.action.openPopup).not.toHaveBeenCalled()
})
