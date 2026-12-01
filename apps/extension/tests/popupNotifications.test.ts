import { clearPopupInbox, dismissPopupSave, POPUP_NOTIFICATIONS_KEY, PopupNotifications, selectPopupNotifications } from '../src/entrypoints/background/popupNotifications'
import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const storageArea = (initial: Record<string, unknown> = {}) => {
  const data: Record<string, unknown> = { ...initial }
  return {
    data,
    get: vi.fn(async (key: string) => ({ [key]: data[key] })),
    set: vi.fn(async (values: Record<string, unknown>) => { Object.assign(data, values) })
  }
}

test('Inbox advances the checkpoint, keeps unfinished saves and starts a new dismissal set', () => {
  const checkpoint = { userKey: 'user', seenAt: 20, pendingIds: ['a', 'opened-again'] }
  expect(clearPopupInbox({ inboxSeenAt: 10, pendingAtInboxIds: ['old'], dismissedIds: ['opened', 'opened-again'] }, checkpoint)).toEqual({
    inboxSeenAt: 20,
    pendingAtInboxIds: ['a'],
    dismissedIds: []
  })
})

test('first use suppresses history and a delayed Inbox visit cannot undo newer state', () => {
  const checkpoint = { userKey: 'user', seenAt: 20, pendingIds: ['processing'] }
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

test('each refresh publishes one result for the toolbar dot and the popup', async () => {
  vi.stubEnv('PUBLIC_BASE_URL', 'https://reader.test')
  const session = storageArea()
  vi.stubGlobal('browser', { storage: { session, local: storageArea({}) } })
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const saved = { kind: 'save' as const, id: 'ready', title: 'Ready' }
  let saves = [saved]
  const popupNotifications = vi.fn(async (_user: string, state?: unknown) => state
    ? { userKey: 'reader', hasSynced: true, subscriptions: [], saves }
    : { userKey: 'reader', hasSynced: true, checkpoint: { userKey: 'reader', seenAt: 1, pendingIds: [] } })
  const showDot = vi.fn()
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, { popupNotifications, readPopupSubscription: vi.fn() }, showDot)

  notifications.refresh()
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(true))
  expect(session.data[POPUP_NOTIFICATIONS_KEY]).toMatchObject({ result: { state: 'ready', items: [saved] } })

  saves = []
  notifications.refresh()
  await vi.waitFor(() => expect(showDot).toHaveBeenLastCalledWith(false))
  expect(session.data[POPUP_NOTIFICATIONS_KEY]).toMatchObject({ result: { state: 'ready', items: [] } })

  notifications.reset()
  expect(showDot).toHaveBeenLastCalledWith(false)
  await vi.waitFor(() => expect(session.data[POPUP_NOTIFICATIONS_KEY]).toMatchObject({ result: { state: 'loading' }, storageKey: null }))
})

test('a shown Inbox clears readable reminders through the bridge checkpoint', async () => {
  vi.stubEnv('PUBLIC_BASE_URL', 'https://reader.test')
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const local = storageArea()
  vi.stubGlobal('browser', { storage: { session: storageArea(), local } })
  const popupNotifications = vi.fn(async (_user: string, state?: unknown) => state
    ? { userKey: 'reader', hasSynced: true, subscriptions: [], saves: [] }
    : { userKey: 'reader', hasSynced: true, checkpoint: { userKey: 'reader', seenAt: 50, pendingIds: ['processing'] } })
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, { popupNotifications, readPopupSubscription: vi.fn() }, vi.fn())
  const [stateKey] = await (async () => {
    notifications.refresh()
    await vi.waitFor(() => expect(Object.keys(local.data)).toHaveLength(1))
    return Object.keys(local.data)
  })()
  local.data[stateKey] = { inboxSeenAt: 10, pendingAtInboxIds: [], dismissedIds: ['opened'] }

  await notifications.inbox()
  expect(popupNotifications).toHaveBeenLastCalledWith('reader')
  expect(local.data[stateKey]).toEqual({ inboxSeenAt: 50, pendingAtInboxIds: ['processing'], dismissedIds: [] })
})

test('notification clicks check sign-in, and an interactive bridge 401 carries the failed token', async () => {
  vi.stubEnv('PUBLIC_BASE_URL', 'https://reader.test')
  const createTab = vi.fn(async () => {})
  const token = `header.${btoa(JSON.stringify({ id: 'reader' }))}.signature`
  const subscription = { kind: 'subscription' as const, id: 'feed', title: 'Feed', throughAt: '2026-11-26T12:00:00Z' }
  const session = storageArea()
  vi.stubGlobal('browser', { tabs: { create: createTab }, storage: { session, local: storageArea() } })
  const readPopupSubscription = vi.fn(async () => 'auth-required' as const)
  const notifications = new PopupNotifications({ getToken: async () => token, hasSession: async () => true }, {
    readPopupSubscription,
    popupNotifications: async (_user: string, state?: unknown) => state
      ? { userKey: 'reader', hasSynced: true, subscriptions: [subscription], saves: [] }
      : { userKey: 'reader', hasSynced: true, checkpoint: { userKey: 'reader', seenAt: 1, pendingIds: [] } }
  }, vi.fn())
  notifications.refresh()
  await vi.waitFor(() => expect(session.data[POPUP_NOTIFICATIONS_KEY]).toMatchObject({ result: { state: 'ready', items: [subscription] } }))
  const checkLogin = vi.fn(async (failedToken?: string) => !failedToken)
  const click = () => notifications.openNotification({ kind: subscription.kind, id: subscription.id, throughAt: subscription.throughAt }, checkLogin)

  expect(await click()).toBe(true)
  expect(checkLogin).toHaveBeenCalledWith(token)
  expect(readPopupSubscription).toHaveBeenCalledOnce()

  checkLogin.mockResolvedValue(false)
  expect(await click()).toBe(true)
  expect(readPopupSubscription).toHaveBeenCalledOnce()
  expect(createTab).not.toHaveBeenCalled()

  checkLogin.mockResolvedValue(true)
  expect(await notifications.openNotification({ kind: 'save', id: 'not-displayed' }, checkLogin)).toBe(false)
})
