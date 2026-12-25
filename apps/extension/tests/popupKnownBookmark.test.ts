import { type BookmarkLookupResult, PDF_OPERATIONS_KEY } from '@/config/message'

import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), token: 'first', openCollectPopup: vi.fn() }))
vi.mock('../src/utils/analytics', () => ({ eventLog: vi.fn(async () => {}) }))
vi.mock('../src/entrypoints/background/browserService', () => ({
  logTabMessageError: vi.fn(),
  BrowserService: {
    watchPinnedStatusChanges: vi.fn(), setToolbarNotificationDot: vi.fn(), clearToolbarBookmarkChecks: vi.fn(async () => {}),
    setToolbarBookmarkSaved: vi.fn(async () => {}), notifyUrlUpdate: vi.fn(async () => {}), clearContentScript: vi.fn(), forgetToolbarTab: vi.fn(async () => {}),
    openCollectPopup: mocks.openCollectPopup
  }
}))
vi.mock('../src/entrypoints/background/localeAlarm', () => ({ ensureLocaleCalibrationAlarm: async () => {} }))
vi.mock('../src/entrypoints/background/localeService', () => ({ LocaleService: class { initialize = async () => {}; refresh = async () => {} } }))
vi.mock('../src/entrypoints/background/sessionService', () => ({
  SessionService: class { getToken = async () => mocks.token; hasSession = async () => true },
  getTokenIdentityKeys: (token: string) => new Set([token]),
  getSessionAccountKey: async (token: string) => `id:${token}`,
  userInfoMatchesIdentity: () => true
}))
vi.mock('../src/entrypoints/background/bridgeService', () => ({
  BridgeService: class { status = async () => null; lookup = mocks.lookup; startPopupWatch = async () => null }, canUseBridgeState: () => false
}))
vi.mock('../src/entrypoints/background/storageService', () => ({ StorageService: class { clearUserData = async () => {} } }))
vi.mock('../src/entrypoints/background/metricService', () => ({ MetricService: class { track = async () => {} } }))
vi.mock('../src/entrypoints/background/messageHandler', () => ({ MessageHandler: class {} }))

const url = 'https://site.test/article'
const event = () => ({ addListener: vi.fn() })
const createTab = vi.fn(async () => ({}))
let session: Record<string, unknown>
let tabUrl: string
let messages: ReturnType<typeof event>
let updated: ReturnType<typeof event>
let removed: ReturnType<typeof event>

const ready = (bookmark: Partial<NonNullable<BookmarkLookupResult['bookmark']>> | null, state = 'synced') =>
  ({ state, hasSynced: state === 'synced', userKey: mocks.token, bookmark })

beforeEach(async () => {
  session = {}
  tabUrl = url
  mocks.token = 'first'
  mocks.lookup.mockReset().mockResolvedValue(ready(null))
  mocks.openCollectPopup.mockReset()
  createTab.mockClear()
  messages = event()
  updated = event()
  removed = event()
  vi.stubEnv('PUBLIC_BASE_URL', 'https://reader.test')
  vi.stubGlobal('defineBackground', (fn: () => void) => ({ main: fn }))
  const local: Record<string, unknown> = {}
  const area = (store: () => Record<string, unknown>) => ({
    get: async (key: string) => structuredClone({ [key]: store()[key] }),
    set: async (values: object) => { Object.assign(store(), structuredClone(values)) },
    remove: async (key: string) => { delete store()[key] }
  })
  vi.stubGlobal('browser', {
    i18n: { getUILanguage: () => 'en' },
    cookies: { onChanged: event() }, alarms: { onAlarm: event() }, webRequest: { onCompleted: event() },
    storage: { session: area(() => session), local: area(() => local) },
    runtime: { id: 'test', getURL: (path: string) => `chrome-extension://test${path}`, onInstalled: event(), onMessage: messages },
    tabs: { create: createTab, query: async () => [], get: async () => ({ id: 1, url: tabUrl }), onUpdated: updated, onRemoved: removed },
    action: { onClicked: event(), setPopup: async () => {} }, contextMenus: { onClicked: event() }
  })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { default: start } = await import('../src/entrypoints/background/index')
  start.main()
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

const loadPage = () => updated.addListener.mock.calls[0][0](1, { status: 'complete' }, { id: 1, url: tabUrl, status: 'complete' })
const send = (method: string, pageUrl = url) => new Promise<{ ok?: boolean; bookmark?: unknown }>(resolve => messages.addListener.mock.calls[0][0](
  { target: 'action-popup', method, tabId: 1, url: pageUrl }, { id: 'test', url: 'chrome-extension://test/popup.html' }, resolve
))
const known = async (pageUrl = url) => (await send('open', pageUrl)).bookmark
const saved = { uuid: 'bookmark', readable: true, status: 'success' }

it.each([
  ['an unsaved page', null, { state: 'unsaved' }],
  ['a readable bookmark', saved, { state: 'readable', id: 'bookmark' }],
  ['a bookmark in processing', { ...saved, readable: false, status: 'pending' }, { state: 'saved' }],
  ['a failed bookmark', { ...saved, readable: false, status: 'failed' }, { state: 'unsaved' }]
])('returns the state of %s from the page load without another lookup', async (_case, bookmark, expected) => {
  mocks.lookup.mockResolvedValue(ready(bookmark))
  await loadPage()
  mocks.lookup.mockClear()
  expect(await known()).toEqual(expected)
  expect(mocks.lookup).not.toHaveBeenCalled()
})

it('remembers the state that the popup confirmed', async () => {
  mocks.lookup.mockResolvedValue(ready(saved))
  expect(await known()).toBeUndefined()
  await send('bookmark-state')
  expect(await known()).toEqual({ state: 'readable', id: 'bookmark' })
})

it('does not remember an unconfirmed result and keeps the earlier one', async () => {
  mocks.lookup.mockResolvedValue(ready(null, 'not-ready'))
  await loadPage()
  expect(await known()).toBeUndefined()

  mocks.lookup.mockResolvedValue(ready(saved))
  await loadPage()
  mocks.lookup.mockResolvedValue(null)
  await loadPage()
  expect(await known()).toEqual({ state: 'readable', id: 'bookmark' })
})

it('does not use a state from another URL or account', async () => {
  await loadPage()
  expect(await known(url + '?page=2')).toBeUndefined()
  mocks.token = 'second'
  expect(await known()).toBeUndefined()
  mocks.token = 'first'
  expect(await known()).toEqual({ state: 'unsaved' })
})

it.each([
  ['the tab moved to another URL', () => { tabUrl = 'https://site.test/next' }],
  ['the account changed', () => { mocks.token = 'second' }]
])('does not remember a result when %s during the lookup', async (_case, change) => {
  mocks.lookup.mockImplementation(async () => { const result = ready(null); change(); return result })
  await loadPage()
  expect(Object.keys(session).filter(key => key.startsWith('slax:action-popup-bookmark:'))).toEqual([])
})

it('forgets the state when the tab closes', async () => {
  await loadPage()
  expect(await known()).toEqual({ state: 'unsaved' })
  removed.addListener.mock.calls[0][0](1)
  await vi.waitFor(async () => expect(await known()).toBeUndefined())
})

it('shows a running and an acknowledged save instead of an earlier unsaved state', async () => {
  await loadPage()
  let finish!: (result: unknown) => void
  mocks.openCollectPopup.mockReturnValue(new Promise(resolve => { finish = resolve }))
  const save = send('save')
  await vi.waitFor(() => expect(mocks.openCollectPopup).toHaveBeenCalled())
  expect(await known()).toEqual({ state: 'saving' })
  finish({ accepted: true })
  await save
  expect(await known()).toEqual({ state: 'saved' })

  mocks.lookup.mockResolvedValue(ready(saved))
  await loadPage()
  expect(await known()).toEqual({ state: 'readable', id: 'bookmark' })
})

it('leaves a page with a PDF operation to the live lookup', async () => {
  await loadPage()
  session[PDF_OPERATIONS_KEY] = [{ id: 'pdf', sourceTabId: 1, sourceUrl: url, account: 'id:first', surface: 'toolbar', state: 'busy', stage: 'reading', expires: Date.now() + 60_000 }]
  expect(await known()).toBeUndefined()
})

it('keeps an acknowledged retry when a background lookup still finds the earlier failure', async () => {
  mocks.openCollectPopup.mockResolvedValue({ accepted: true })
  mocks.lookup.mockResolvedValue(ready({ ...saved, readable: false, status: 'failed' }))
  await send('save')
  await loadPage()
  expect(await known()).toEqual({ state: 'saved' })
})

it('offers a new save after the popup confirms that processing failed', async () => {
  mocks.openCollectPopup.mockResolvedValue({ accepted: true })
  await send('save')
  mocks.lookup.mockResolvedValue(ready({ ...saved, readable: false, status: 'failed' }))
  expect(await send('bookmark-state')).toMatchObject({ bookmark: { state: 'unsaved' } })
  expect(await known()).toEqual({ state: 'unsaved' })
  await send('save')
  expect(mocks.openCollectPopup).toHaveBeenCalledTimes(2)
})

it('opens the known snapshot when the bridge cannot answer', async () => {
  mocks.lookup.mockResolvedValue(ready(saved))
  await loadPage()
  mocks.lookup.mockResolvedValue(null)
  expect(await send('open-bookmark')).toMatchObject({ ok: true })
  expect(createTab).toHaveBeenCalledWith({ url: 'https://reader.test/b/bookmark' })
})

it('does not open a known snapshot that a new lookup no longer finds', async () => {
  mocks.lookup.mockResolvedValue(ready(saved))
  await loadPage()
  mocks.lookup.mockResolvedValue(ready(null))
  expect(await send('open-bookmark')).toMatchObject({ ok: false, bookmark: { state: 'unsaved' } })
  expect(createTab).not.toHaveBeenCalled()
})
