import { ACTION_POPUP_NOTIFICATIONS_KEY, type ActionPopupNotificationsSnapshot } from '../src/config/message'

import { clearPopupInbox, dismissPopupSave, PopupNotifications, selectPopupNotifications } from '../src/entrypoints/background/popupNotifications'
import type { PopupSaveState } from '@commons/frontend-types/frontend'
import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function stubStorage() {
  let state: PopupSaveState = { inboxSeenAt: 1, pendingAtInboxIds: [], dismissedIds: [] }
  let snapshot: ActionPopupNotificationsSnapshot | undefined
  const createTab = vi.fn(async () => {})
  const setSnapshot = vi.fn(async (values: Record<string, ActionPopupNotificationsSnapshot>) => { snapshot = values[ACTION_POPUP_NOTIFICATIONS_KEY] })
  vi.stubEnv('PUBLIC_BASE_URL', 'https://reader.test')
  vi.stubGlobal('browser', { tabs: { create: createTab }, storage: {
    local: {
      get: async (key: string) => ({ [key]: state }),
      set: async (values: Record<string, PopupSaveState>) => { state = Object.values(values)[0] }
    },
    session: {
      get: async (key: string) => ({ [key]: snapshot }),
      set: setSnapshot
    }
  } })
  return { snapshot: () => snapshot, setSnapshot, createTab }
}

test('Inbox clears all ready saves and retains older unfinished bookmarks', () => {
  const checkpoint = {
    userKey: 'user',
    seenAt: 20,
    ready: [{ id: 'b', createdAt: 11 }, { id: 'c', createdAt: 12 }, { id: 'd', createdAt: 13 }],
    pendingIds: ['a']
  }
  expect(clearPopupInbox({ inboxSeenAt: 10, pendingAtInboxIds: [], dismissedIds: ['opened'] }, checkpoint)).toEqual({
    inboxSeenAt: 20,
    pendingAtInboxIds: ['a'],
    dismissedIds: ['opened', 'b', 'c', 'd']
  })
})

test('first use suppresses history and a delayed Inbox event cannot undo newer state', () => {
  const checkpoint = { userKey: 'user', seenAt: 20, ready: [{ id: 'old', createdAt: 15 }], pendingIds: ['processing'] }
  const baseline = clearPopupInbox(undefined, checkpoint)
  expect(baseline).toEqual({ inboxSeenAt: 20, pendingAtInboxIds: ['processing'], dismissedIds: [] })
  const afterClick = dismissPopupSave(baseline, 'processing')
  expect(clearPopupInbox(afterClick, { ...checkpoint, seenAt: 19 })).toBe(afterClick)
  expect(afterClick.dismissedIds).toEqual(['processing'])
})

test('both kinds share the slots, otherwise one kind can fill both', () => {
  const subscriptions = ['one', 'two'].map(code => ({ kind: 'subscription' as const, id: code, title: code, throughAt: '2026-11-26T12:00:00Z' }))
  const saves = ['first', 'second'].map(id => ({ kind: 'save' as const, id, title: id }))
  expect(selectPopupNotifications(subscriptions, saves)).toEqual([subscriptions[0], saves[0]])
  expect(selectPopupNotifications(subscriptions, [])).toEqual(subscriptions)
  expect(selectPopupNotifications([], saves)).toEqual(saves)
  expect(selectPopupNotifications([], [])).toEqual([])
})

test('the toolbar and popup share a session snapshot and one live watch', async () => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const session = { getToken: async () => token, hasSession: vi.fn(async () => true) }
  const saved = { kind: 'save' as const, id: 'ready', title: 'Ready' }
  let saves = [saved]
  const startPopupWatch = vi.fn<(id: string) => Promise<boolean>>(async () => true)
  const bridge = {
    startPopupWatch,
    stopPopupWatch: vi.fn(async () => {}),
    readPopupSubscription: vi.fn(async () => true),
    popupNotifications: async () => ({ userKey: 'reader', hasSynced: true, subscriptions: [], saves })
  }
  const showDot = vi.fn()
  const notifications = new PopupNotifications(session, bridge, showDot)

  notifications.refresh()
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(true))

  const first = storage.snapshot()!
  expect(first.result).toEqual({ state: 'ready', items: [saved] })
  expect(await notifications.openPopup()).toBe(first.accountKey)
  await vi.waitFor(() => expect(storage.snapshot()!.revision).toBeGreaterThan(first.revision))
  expect(storage.snapshot()?.result).toEqual(first.result)
  expect(startPopupWatch).toHaveBeenCalledOnce()

  const [watchId] = startPopupWatch.mock.calls[0]
  saves = []
  notifications.refresh(watchId)
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(false))
  expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [] })

  saves = [saved]
  notifications.refresh(watchId)
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(true))
  notifications.bridgeReady()
  await vi.waitFor(() => expect(startPopupWatch).toHaveBeenCalledTimes(2))
  notifications.reset()
  expect(showDot).toHaveBeenLastCalledWith(false)
  await vi.waitFor(() => expect(storage.snapshot()).toMatchObject({ accountKey: null, result: { state: 'loading' } }))
})

test('notification clicks check sign-in, and an interactive bridge 401 carries the failed token', async () => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const subscription = { kind: 'subscription' as const, id: 'feed', title: 'Feed', throughAt: '2026-11-26T12:00:00Z' }
  const readPopupSubscription = vi.fn(async () => 'auth-required' as const)
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, {
    startPopupWatch: async () => true,
    stopPopupWatch: async () => {},
    readPopupSubscription,
    popupNotifications: async () => ({ userKey: 'reader', hasSynced: true, subscriptions: [subscription], saves: [] })
  }, vi.fn())
  const checkLogin = vi.fn(async (failedToken?: string) => !failedToken)
  const accountKey = await notifications.openPopup()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [subscription] }))
  const click = (key = accountKey) => notifications.openNotification({ accountKey: key, kind: subscription.kind, id: subscription.id, throughAt: subscription.throughAt }, checkLogin)

  await expect(click('old-account')).resolves.toBe(false)
  expect(readPopupSubscription).not.toHaveBeenCalled()
  await expect(click()).resolves.toBe(true)
  expect(checkLogin).toHaveBeenCalledWith(token)
  expect(readPopupSubscription).toHaveBeenCalledOnce()

  checkLogin.mockResolvedValue(false)
  await expect(click()).resolves.toBe(true)
  expect(readPopupSubscription).toHaveBeenCalledOnce()
  expect(storage.createTab).not.toHaveBeenCalled()
})

test('a refresh started before a reminder was dismissed cannot republish it', async () => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const saved = { kind: 'save' as const, id: 'ready', title: 'Ready' }
  const data = { userKey: 'reader', hasSynced: true, subscriptions: [], saves: [saved] }
  let finishRead!: (value: typeof data) => void
  const popupNotifications = vi.fn(async (_user: string, state?: PopupSaveState) => ({
    ...data,
    saves: state?.dismissedIds.includes(saved.id) ? [] : [saved]
  }))
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, {
    startPopupWatch: async () => true,
    stopPopupWatch: async () => {},
    readPopupSubscription: async () => true,
    popupNotifications
  }, vi.fn())
  const accountKey = await notifications.openPopup()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [saved] }))

  popupNotifications.mockImplementationOnce(() => new Promise(resolve => { finishRead = resolve }))
  notifications.refresh()
  await vi.waitFor(() => expect(finishRead).toBeDefined())
  storage.setSnapshot.mockClear()
  await expect(notifications.openNotification({ accountKey, kind: saved.kind, id: saved.id }, async () => true)).resolves.toBe(true)
  expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [] })
  finishRead(data)
  await vi.waitFor(() => expect(storage.setSnapshot).toHaveBeenCalledTimes(2))
  for (const [value] of storage.setSnapshot.mock.calls) expect(value[ACTION_POPUP_NOTIFICATIONS_KEY].result).toEqual({ state: 'ready', items: [] })
})

test('a still-visible save reminder opens Inbox after another item displaces it from the stored slots', async () => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const saved = { kind: 'save' as const, id: 'ready', title: 'Ready' }
  let saves = [saved]
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, {
    startPopupWatch: async () => true,
    stopPopupWatch: async () => {},
    readPopupSubscription: async () => true,
    popupNotifications: async () => ({ userKey: 'reader', hasSynced: true, subscriptions: [], saves })
  }, vi.fn())
  const accountKey = await notifications.openPopup()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [saved] }))
  saves = [{ ...saved, id: 'higher' }, { ...saved, id: 'other' }]
  notifications.refresh()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: saves }))
  const click = () => notifications.openNotification({ accountKey, kind: saved.kind, id: saved.id }, async () => true)
  storage.createTab.mockRejectedValueOnce(new Error('Tab unavailable'))
  await expect(click()).rejects.toThrow('Tab unavailable')
  storage.createTab.mockClear()
  await expect(click()).resolves.toBe(true)
  expect(storage.createTab).toHaveBeenCalledExactlyOnceWith({ url: 'https://reader.test/bookmarks' })
})

test('a subscription cursor write prunes the displayed row while an older refresh is still in flight', async () => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const subscription = { kind: 'subscription' as const, id: 'feed', title: 'Feed', throughAt: '2026-11-26T12:00:00Z' }
  const data = { userKey: 'reader', hasSynced: true, subscriptions: [subscription], saves: [] }
  let read = false
  let finishRead!: (value: typeof data) => void
  const popupNotifications = vi.fn(async () => ({ ...data, subscriptions: read ? [] : [subscription] }))
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, {
    startPopupWatch: async () => true,
    stopPopupWatch: async () => {},
    readPopupSubscription: async () => { read = true; return true },
    popupNotifications
  }, vi.fn())
  const accountKey = await notifications.openPopup()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [subscription] }))
  popupNotifications.mockImplementationOnce(() => new Promise(resolve => { finishRead = resolve }))
  notifications.refresh()
  await vi.waitFor(() => expect(finishRead).toBeDefined())
  storage.setSnapshot.mockClear()
  await expect(notifications.openNotification({ accountKey, ...subscription }, async () => true)).resolves.toBe(true)
  expect(storage.createTab).toHaveBeenCalledExactlyOnceWith({ url: 'https://reader.test/bookmarks?filter=inbox&sub_code=feed' })
  expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [] })
  finishRead(data)
  await vi.waitFor(() => expect(storage.setSnapshot).toHaveBeenCalledTimes(2))
  for (const [value] of storage.setSnapshot.mock.calls) expect(value[ACTION_POPUP_NOTIFICATIONS_KEY].result).toEqual({ state: 'ready', items: [] })
})
