import { ACTION_POPUP_NOTIFICATIONS_KEY, type ActionPopupNotificationsSnapshot } from '../src/config/message'

import { clearPopupInbox, dismissPopupSave, PopupNotifications, selectPopupNotifications } from '../src/entrypoints/background/popupNotifications'
import type { PopupSaveState, PopupSubscriptionNotification } from '@commons/frontend-types/frontend'
import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function stubStorage() {
  const state: PopupSaveState = { inboxSeenAt: 1, pendingAtInboxIds: [], dismissedIds: [] }
  const local = new Map<string, unknown>()
  let snapshot: ActionPopupNotificationsSnapshot | undefined
  const createTab = vi.fn(async () => {})
  const setSnapshot = vi.fn(async (values: Record<string, ActionPopupNotificationsSnapshot>) => { snapshot = values[ACTION_POPUP_NOTIFICATIONS_KEY] })
  vi.stubEnv('PUBLIC_BASE_URL', 'https://reader.test')
  vi.stubGlobal('browser', { tabs: { create: createTab }, storage: {
    local: {
      get: async (key: string) => ({ [key]: local.get(key) ?? (key.startsWith('popup-inbox:') ? state : undefined) }),
      set: async (values: Record<string, unknown>) => { for (const [key, value] of Object.entries(values)) local.set(key, value) }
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

test.each([true, false])('the toolbar watch leaves save-only notifications in the Popup without a dot (candidates: %s)', async withCandidates => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const session = { getToken: async () => token, hasSession: vi.fn(async () => true) }
  const saved = { kind: 'save' as const, id: 'ready', title: 'Ready' }
  const subscription = { kind: 'subscription' as const, id: 'feed', title: 'Feed', throughAt: '2026-11-26T12:00:00Z' }
  let subscriptions: PopupSubscriptionNotification[] = []
  const startPopupWatch = vi.fn<(id: string) => Promise<boolean>>(async () => true)
  const bridge = {
    startPopupWatch,
    stopPopupWatch: vi.fn(async () => {}),
    readPopupSubscription: vi.fn(async () => true),
    popupNotifications: async () => ({
      userKey: 'reader', hasSynced: true, subscriptions, saves: [saved],
      ...(withCandidates && { candidates: [...subscriptions, saved] })
    })
  }
  const showDot = vi.fn()
  const notifications = new PopupNotifications(session, bridge, showDot)

  notifications.refresh()
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(false))

  const first = storage.snapshot()!
  expect(first.result).toMatchObject({ state: 'ready', items: [saved] })
  expect((await notifications.openPopup()).accountKey).toBe(first.accountKey)
  await vi.waitFor(() => expect(storage.snapshot()!.revision).toBeGreaterThan(first.revision))
  expect(storage.snapshot()?.result).toEqual(first.result)
  expect(startPopupWatch).toHaveBeenCalledOnce()

  const [watchId] = startPopupWatch.mock.calls[0]
  subscriptions = [subscription]
  notifications.refresh(watchId)
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(true))
  expect(storage.snapshot()?.result).toMatchObject({ state: 'ready', items: [subscription, saved] })
  notifications.bridgeReady()
  await vi.waitFor(() => expect(startPopupWatch).toHaveBeenCalledTimes(2))
  notifications.reset()
  expect(showDot).toHaveBeenLastCalledWith(false)
  await vi.waitFor(() => expect(storage.snapshot()).toMatchObject({ accountKey: null, result: { state: 'loading' } }))
})

test('opening acknowledges subscriptions and only a new subscription update can relight the dot', async () => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const session = { getToken: async () => token, hasSession: async () => true }
  const subscription = { kind: 'subscription' as const, id: 'feed', title: 'Feed', throughAt: '2026-11-26T12:00:00Z' }
  const save = { kind: 'save' as const, id: 'ready', title: 'Ready' }
  const hidden = { kind: 'save' as const, id: 'hidden', title: 'Hidden' }
  const saveKey = { kind: save.kind, id: save.id }
  const hiddenKey = { kind: hidden.kind, id: hidden.id }
  const subscriptionKey = { kind: subscription.kind, id: subscription.id, throughAt: subscription.throughAt }
  let saves = [save]
  let subscriptions = [subscription]
  let candidates = [subscriptionKey, saveKey, hiddenKey]
  const bridge = {
    startPopupWatch: async () => true,
    stopPopupWatch: async () => {},
    readPopupSubscription: async () => true,
    popupNotifications: async () => ({ userKey: 'reader', hasSynced: true, subscriptions, saves, candidates })
  }
  const showDot = vi.fn()
  let notifications = new PopupNotifications(session, bridge, showDot)
  const refresh = async () => {
    const revision = storage.snapshot()?.revision ?? 0
    notifications.refresh()
    await vi.waitFor(() => expect(storage.snapshot()?.revision).toBeGreaterThan(revision))
  }

  await refresh()
  const { accountKey, toolbarCandidates } = await notifications.openPopup()
  expect(showDot).toHaveBeenLastCalledWith(true)
  await notifications.acknowledgeToolbarDot(accountKey, toolbarCandidates!)
  expect(showDot).toHaveBeenLastCalledWith(false)
  expect(storage.snapshot()?.result).toMatchObject({ state: 'ready', items: [subscription, save] })

  saves = [hidden]
  candidates = [subscriptionKey, hiddenKey]
  notifications = new PopupNotifications(session, bridge, showDot)
  await refresh()
  expect(storage.snapshot()?.result).toMatchObject({ state: 'ready', items: [subscription, hidden] })
  expect(showDot).toHaveBeenLastCalledWith(false)

  const newer = { ...subscription, throughAt: '2026-11-27T12:00:00Z' }
  subscriptions = [newer]
  candidates = [{ ...subscriptionKey, throughAt: newer.throughAt }, hiddenKey]
  await refresh()
  expect(showDot).toHaveBeenLastCalledWith(true)
  const updated = await notifications.openPopup()
  await notifications.acknowledgeToolbarDot(updated.accountKey, updated.toolbarCandidates!)
  expect(showDot).toHaveBeenLastCalledWith(false)

  candidates = [...candidates, { kind: 'save', id: 'newly-readable' }]
  await refresh()
  expect(storage.snapshot()?.result).toMatchObject({ state: 'ready', items: [newer, hidden] })
  expect(showDot).toHaveBeenLastCalledWith(false)

  candidates = [...candidates, { ...subscriptionKey, id: 'off-slot' }]
  await refresh()
  expect(storage.snapshot()?.result).toMatchObject({ state: 'ready', items: [newer, hidden] })
  expect(showDot).toHaveBeenLastCalledWith(true)
})

test('a Popup acknowledgement is bounded by the opening snapshot even when the refresh publishes first', async () => {
  const storage = stubStorage()
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const original = { kind: 'subscription' as const, id: 'feed', title: 'Feed', throughAt: '2026-11-26T12:00:00Z' }
  const newer = { ...original, throughAt: '2026-11-27T12:00:00Z' }
  const first = {
    userKey: 'reader', hasSynced: true, subscriptions: [original], saves: [],
    candidates: [original]
  }
  let resolveRead!: (value: typeof first) => void
  const popupNotifications = vi.fn(async () => first)
  const showDot = vi.fn()
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, {
    startPopupWatch: async () => true,
    stopPopupWatch: async () => {},
    readPopupSubscription: async () => true,
    popupNotifications
  }, showDot)
  notifications.refresh()
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(true))
  const { accountKey, toolbarCandidates } = await notifications.openPopup()
  await notifications.acknowledgeToolbarDot('stale-account', toolbarCandidates!)
  expect(showDot).toHaveBeenLastCalledWith(true)

  popupNotifications.mockImplementationOnce(() => new Promise(resolve => { resolveRead = resolve }))
  notifications.refresh()
  await vi.waitFor(() => expect(resolveRead).toBeDefined())
  resolveRead({ ...first, subscriptions: [newer], candidates: [newer] })
  await vi.waitFor(() => expect(storage.snapshot()?.result).toMatchObject({ state: 'ready', items: [newer] }))
  expect(showDot).toHaveBeenLastCalledWith(true)
  await notifications.acknowledgeToolbarDot(accountKey, toolbarCandidates!)
  expect(showDot).toHaveBeenLastCalledWith(true)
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
  const { accountKey } = await notifications.openPopup()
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
  const { accountKey } = await notifications.openPopup()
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
  const { accountKey } = await notifications.openPopup()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [saved] }))
  saves = [{ ...saved, id: 'higher' }, { ...saved, id: 'other' }]
  notifications.refresh()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: saves }))
  const click = () => notifications.openNotification({ accountKey, kind: saved.kind, id: saved.id }, async () => true)
  storage.createTab.mockRejectedValueOnce(new Error('Tab unavailable'))
  await expect(click()).rejects.toThrow('Tab unavailable')
  storage.createTab.mockClear()
  await expect(click()).resolves.toBe(true)
  expect(storage.createTab).toHaveBeenCalledExactlyOnceWith({ url: 'https://reader.test/' })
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
  const { accountKey } = await notifications.openPopup()
  await vi.waitFor(() => expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [subscription] }))
  popupNotifications.mockImplementationOnce(() => new Promise(resolve => { finishRead = resolve }))
  notifications.refresh()
  await vi.waitFor(() => expect(finishRead).toBeDefined())
  storage.setSnapshot.mockClear()
  await expect(notifications.openNotification({ accountKey, ...subscription }, async () => true)).resolves.toBe(true)
  expect(storage.createTab).toHaveBeenCalledExactlyOnceWith({ url: 'https://reader.test/?filter=inbox&sub_code=feed' })
  expect(storage.snapshot()?.result).toEqual({ state: 'ready', items: [] })
  finishRead(data)
  await vi.waitFor(() => expect(storage.setSnapshot).toHaveBeenCalledTimes(2))
  for (const [value] of storage.setSnapshot.mock.calls) expect(value[ACTION_POPUP_NOTIFICATIONS_KEY].result).toEqual({ state: 'ready', items: [] })
})
