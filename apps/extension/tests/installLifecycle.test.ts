import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  activate: vi.fn(async () => {}),
  reset: vi.fn(async () => {}),
  menus: vi.fn(async () => {}),
  openTab: vi.fn(),
  hasSession: vi.fn(async () => false),
  getToken: vi.fn<() => Promise<string | null>>(async () => null),
  lookup: vi.fn<() => Promise<unknown>>(async () => null),
  status: vi.fn(async () => ({ ok: false })),
  alarm: vi.fn(async () => {}),
  eventLog: vi.fn(async () => {})
}))
vi.mock('../src/utils/analytics', () => ({ eventLog: mocks.eventLog }))
vi.mock('../src/entrypoints/background/browserService', () => ({ BrowserService: {
  activateContentScripts: mocks.activate, resetContentScripts: mocks.reset,
  registerContextMenus: mocks.menus, openTab: mocks.openTab,
  watchPinnedStatusChanges: vi.fn(), setToolbarNotificationDot: vi.fn(), clearToolbarBookmarkChecks: vi.fn(async () => {})
} }))
vi.mock('../src/entrypoints/background/localeAlarm', () => ({ ensureLocaleCalibrationAlarm: mocks.alarm }))
vi.mock('../src/entrypoints/background/localeService', () => ({ LocaleService: class {
  initialize = async () => {}
  refresh = async () => {}
  invalidateSession = async () => {}
} }))
vi.mock('../src/entrypoints/background/sessionService', () => ({
  SessionService: class { getToken = mocks.getToken; hasSession = mocks.hasSession; clearSession = async () => true },
  getTokenIdentityKeys: (token: string | null) => new Set(token ? ['reader'] : []),
  getSessionAccountKey: async (token: string) => token === 'analytics-token' ? 'id:reader' : null,
  userInfoMatchesIdentity: () => false
}))
vi.mock('../src/entrypoints/background/bridgeService', () => ({
  BridgeService: class { status = mocks.status; lookup = mocks.lookup; teardown = async () => {} }, canUseBridgeState: () => false
}))
vi.mock('../src/entrypoints/background/storageService', () => ({ StorageService: class { clearUserData = async () => {} } }))
vi.mock('../src/entrypoints/background/metricService', () => ({ MetricService: class {} }))
vi.mock('../src/entrypoints/background/messageHandler', () => ({ MessageHandler: class {} }))

const event = () => ({ addListener: vi.fn() })
let installed: ReturnType<typeof event>
let toolbar: ReturnType<typeof event>
let messages: ReturnType<typeof event>
const setPopup = vi.fn(async () => {})
const createTab = vi.fn(async () => {})
const getTab = vi.fn<() => Promise<{ id: number; url: string }>>()
const updateTab = vi.fn(async () => {})
const queryTabs = vi.fn(async (): Promise<{ id: number; url: string }[]> => [])

beforeEach(async () => {
  vi.clearAllMocks()
  mocks.activate.mockResolvedValue(undefined)
  mocks.reset.mockResolvedValue(undefined)
  mocks.hasSession.mockResolvedValue(false)
  mocks.getToken.mockResolvedValue(null)
  mocks.lookup.mockResolvedValue(null)
  mocks.status.mockResolvedValue({ ok: false })
  installed = event()
  toolbar = event()
  messages = event()
  queryTabs.mockResolvedValue([])
  vi.stubEnv('PUBLIC_BASE_URL', 'https://reader.test')
  vi.stubGlobal('analytics', { setEnabled: vi.fn() })
  vi.stubGlobal('defineBackground', (fn: () => void) => ({ main: fn }))
  vi.stubGlobal('browser', {
    i18n: { getUILanguage: () => 'en' },
    cookies: { onChanged: event() }, alarms: { onAlarm: event() },
    webRequest: { onCompleted: event() },
    scripting: { executeScript: vi.fn() },
    runtime: { id: 'test', getURL: (path: string) => `chrome-extension://test${path}`, onConnect: event(), onInstalled: installed, onMessage: messages, setUninstallURL: vi.fn() },
    tabs: { query: queryTabs, get: getTab, create: createTab, update: updateTab, onUpdated: event(), onRemoved: event(), onActivated: event() },
    action: { onClicked: toolbar, setPopup }, contextMenus: { onClicked: event() }, commands: { onCommand: event() }
  })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { default: start } = await import('../src/entrypoints/background/index')
  start.main()
  await Promise.resolve()
})

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

const install = (reason: string) => installed.addListener.mock.calls[0][0]({ reason })

test('first install activates only after readiness reset and preserves logged-out onboarding', async () => {
  let resolveReset!: () => void
  mocks.reset.mockImplementationOnce(() => new Promise(resolve => { resolveReset = resolve }))
  const pending = install('install')
  expect(mocks.activate).not.toHaveBeenCalled()
  resolveReset()
  await pending
  expect(mocks.activate).toHaveBeenCalledOnce()
  expect(mocks.menus).toHaveBeenCalledOnce()
  expect(mocks.alarm).toHaveBeenCalled()
  expect(mocks.openTab).toHaveBeenCalledWith('https://reader.test/guide?from=extension')
  expect(analytics.setEnabled).toHaveBeenCalledWith(true)
})

test.each(['update', 'chrome_update', 'shared_module_update'])('%s does not activate existing tabs', async reason => {
  await install(reason)
  expect(mocks.reset).toHaveBeenCalledOnce()
  expect(mocks.activate).not.toHaveBeenCalled()
  expect(mocks.menus).toHaveBeenCalledOnce()
  expect(mocks.openTab).not.toHaveBeenCalled()
})

test('worker startup alone never activates existing tabs', () => {
  expect(mocks.activate).not.toHaveBeenCalled()
})

test('signed-out toolbar clicks and stale popup actions use the same login tab', async () => {
  const url = 'https://reader.test/login?from=extension'
  await vi.waitFor(() => expect(setPopup).toHaveBeenLastCalledWith({ popup: '' }))
  expect(createTab).not.toHaveBeenCalled()
  toolbar.addListener.mock.calls[0][0]({ id: 1, windowId: 1 })
  await vi.waitFor(() => expect(createTab).toHaveBeenCalledWith({ url }))

  queryTabs.mockResolvedValue([{ id: 2, url }])
  const popupSender = { id: 'test', url: 'chrome-extension://test/popup.html' }
  const passiveLookup = await new Promise(resolve => messages.addListener.mock.calls[0][0](
    { target: 'action-popup', method: 'bookmark-state' }, popupSender, resolve
  ))
  expect(passiveLookup).toEqual({ ok: false })
  expect(updateTab).not.toHaveBeenCalled()

  for (const method of ['open', 'save', 'open-inbox', 'bookmark-state']) {
    const response = await new Promise(resolve => messages.addListener.mock.calls[0][0](
      { target: 'action-popup', method, interactive: true }, popupSender, resolve
    ))
    expect(response).toEqual({ ok: true, redirected: true })
  }
  expect(createTab).toHaveBeenCalledOnce()
  expect(updateTab).toHaveBeenCalledWith(2, { active: true })
})

test('opens Inbox at the web home URL for a signed-in user', async () => {
  mocks.hasSession.mockResolvedValue(true)
  const response = await new Promise(resolve => messages.addListener.mock.calls[0][0](
    { target: 'action-popup', method: 'open-inbox' }, { id: 'test', url: 'chrome-extension://test/popup.html' }, resolve
  ))

  expect(response).toEqual({ ok: true })
  expect(createTab).toHaveBeenCalledExactlyOnceWith({ url: 'https://reader.test/' })
})

test('reports the Popup view and four registered actions through the first-party event writer', async () => {
  const token = 'analytics-token'
  const accountKey = 'popup-inbox:https://reader.test:id:reader'
  const occurredAt = Date.UTC(2026, 11, 7, 12)
  const sender = { id: 'test', url: 'chrome-extension://test/popup.html' }
  mocks.hasSession.mockResolvedValue(true)
  mocks.getToken.mockResolvedValue(token)
  const report = (action: string, account = accountKey) => new Promise(resolve => {
    const handled = messages.addListener.mock.calls[0][0](
      { target: 'action-popup', method: 'track', action, accountKey: account, occurredAt }, sender, resolve
    )
    if (!handled) resolve(undefined)
  })

  expect(await report('view')).toEqual({ ok: true })
  for (const [action, elementId] of [
    ['save', 'toolbar_popup_save_button'], ['open-bookmark', 'toolbar_popup_open_bookmark_button'],
    ['open-inbox', 'toolbar_popup_inbox_button'], ['open-notification', 'toolbar_popup_notification_row']
  ]) {
    expect(await report(action)).toEqual({ ok: true })
    expect(mocks.eventLog).toHaveBeenLastCalledWith({
      event_name: 'element_clicked', occurred_at: new Date(occurredAt).toISOString(),
      properties: { screen_name: 'toolbar_popup', element_id: elementId }
    }, token)
  }
  expect(mocks.eventLog).toHaveBeenNthCalledWith(1, {
    event_name: 'screen_viewed', occurred_at: new Date(occurredAt).toISOString(), properties: { screen_name: 'toolbar_popup' }
  }, token)
  await report('retry')
  await report('save', 'stale-account')
  mocks.hasSession.mockResolvedValue(false)
  await report('save')
  expect(mocks.eventLog).toHaveBeenCalledTimes(5)
})

test('opens the bookmark reader only when it differs from the active reader page', async () => {
  const id = 'a0c8ef29-bdbf-40bc-acc9-869dc38a2d1a'
  const ownReader = `https://reader.test/b/${id}`
  const sharedReader = 'https://share.reader.test/b/7fafd15f-1d69-4f36-a9a1-41b6779fa670'
  vi.stubEnv('SHARE_BASE_URL', 'https://share.reader.test')
  mocks.hasSession.mockResolvedValue(true)
  mocks.getToken.mockResolvedValue('fixture-token')
  mocks.lookup.mockResolvedValue({ state: 'synced', hasSynced: true, userKey: 'reader', bookmark: { uuid: id, readable: true, status: 'success' } })
  const popupMessage = (method: string, url: string) => {
    getTab.mockResolvedValue({ id: 1, url })
    return new Promise(resolve => messages.addListener.mock.calls[0][0](
      { target: 'action-popup', method, tabId: 1, url }, { id: 'test', url: 'chrome-extension://test/popup.html' }, resolve
    ))
  }

  const current = { state: 'current-reader' }
  expect(await popupMessage('bookmark-state', ownReader + '?from=inbox#paragraph')).toEqual({ ok: true, bookmark: current })
  expect(await popupMessage('open-bookmark', ownReader)).toEqual({ ok: false, bookmark: current })
  expect(createTab).not.toHaveBeenCalled()

  for (const source of [sharedReader, 'https://example.test/article']) {
    expect(await popupMessage('bookmark-state', source)).toEqual({ ok: true, bookmark: { state: 'readable', id } })
  }
  expect(browser.scripting.executeScript).not.toHaveBeenCalled()
  expect(await popupMessage('open-bookmark', sharedReader)).toEqual({ ok: true })
  expect(createTab).toHaveBeenCalledExactlyOnceWith({ url: ownReader })
})

test('query failure does not interrupt installation and does not expose raw errors', async () => {
  mocks.activate.mockRejectedValueOnce(new Error('Private URL'))
  await expect(install('install')).resolves.toBeUndefined()
  expect(mocks.menus).toHaveBeenCalledOnce()
  expect(mocks.openTab).toHaveBeenCalledOnce()
  expect(console.warn).toHaveBeenCalledWith('[install] collector activation failed')
  expect(analytics.setEnabled).toHaveBeenCalledWith(true)
})

test('pending activation does not delay authenticated install synchronization', async () => {
  let finishActivation!: () => void
  mocks.activate.mockImplementationOnce(() => new Promise(resolve => { finishActivation = resolve }))
  mocks.hasSession.mockResolvedValue(true)
  await install('install')
  expect(mocks.activate).toHaveBeenCalledOnce()
  expect(mocks.status).toHaveBeenCalledOnce()
  expect(mocks.openTab).not.toHaveBeenCalled()
  expect(analytics.setEnabled).toHaveBeenCalledWith(true)
  finishActivation()
})
