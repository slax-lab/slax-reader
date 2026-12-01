import type { BridgeService } from './bridgeService'
import { getSessionAccountKey, getTokenIdentityKeys, type SessionService } from './sessionService'
import type { PopupBookmarkCheckpoint, PopupNotification, PopupNotificationResult, PopupSaveNotification, PopupSaveState, PopupSubscriptionNotification } from '@commons/frontend-types/frontend'

export function clearPopupInbox(state: PopupSaveState | undefined, checkpoint: PopupBookmarkCheckpoint): PopupSaveState {
  if (state && checkpoint.seenAt <= state.inboxSeenAt) return state
  // Everything readable is no newer than seenAt, so time alone clears it; a dismissed save that is reprocessing stays cleared.
  const dismissed = new Set(state?.dismissedIds)
  return {
    inboxSeenAt: checkpoint.seenAt,
    pendingAtInboxIds: checkpoint.pendingIds.filter(id => !dismissed.has(id)),
    dismissedIds: []
  }
}

export function dismissPopupSave(state: PopupSaveState, id: string): PopupSaveState {
  return {
    ...state,
    pendingAtInboxIds: state.pendingAtInboxIds.filter(pendingId => pendingId !== id),
    dismissedIds: [...new Set([...state.dismissedIds, id])]
  }
}

export function selectPopupNotifications(subscriptions: PopupSubscriptionNotification[], saves: PopupSaveNotification[]): PopupNotification[] {
  if (subscriptions.length && saves.length) return [subscriptions[0], saves[0]]
  return (subscriptions.length ? subscriptions : saves).slice(0, 2)
}

export const POPUP_NOTIFICATIONS_KEY = 'slax:action-popup-notifications'
export type StoredPopupNotifications = { result: PopupNotificationResult; storageKey: string | null; at: number }
type PopupAccount = { userKey: string; storageKey: string }

export class PopupNotifications {
  private writes: Promise<unknown> = Promise.resolve()
  private readonly startedAt = Date.now()
  private checking = false
  private dirty = false
  private generation = 0

  constructor(
    private session: Pick<SessionService, 'hasSession' | 'getToken'>,
    private bridge: Pick<BridgeService, 'popupNotifications' | 'readPopupSubscription'>,
    private showToolbarDot: (hasUnread: boolean) => void
  ) {}

  private async account(): Promise<PopupAccount | null> {
    if (!(await this.session.hasSession())) return null
    const token = await this.session.getToken()
    if (!token) return null
    const [userKey] = getTokenIdentityKeys(token)
    const accountKey = await getSessionAccountKey(token)
    if (!userKey || !accountKey) return null
    return { userKey, storageKey: `popup-inbox:${new URL(process.env.PUBLIC_BASE_URL || '').origin}:${accountKey}` }
  }

  private async state(account: PopupAccount): Promise<PopupSaveState | undefined> {
    return (await browser.storage.local.get(account.storageKey))[account.storageKey] as PopupSaveState | undefined
  }

  private write(account: PopupAccount, update: (old: PopupSaveState | undefined) => PopupSaveState | undefined) {
    const next = this.writes.then(async () => {
      if ((await this.account())?.storageKey !== account.storageKey) return false
      const old = await this.state(account)
      const updated = update(old)
      if (!updated) return false
      if (old !== updated) await browser.storage.local.set({ [account.storageKey]: updated })
      return true
    })
    this.writes = next.catch(() => undefined)
    return next
  }

  /** The current account's main Inbox was shown; clear the reminders it displayed. */
  async inbox() {
    const account = await this.account()
    if (!account) return
    const checkpoint = (await this.bridge.popupNotifications(account.userKey))?.checkpoint
    if (!checkpoint || checkpoint.userKey !== account.userKey) return
    if (await this.write(account, old => clearPopupInbox(old, checkpoint))) this.refresh()
  }

  refresh() {
    this.dirty = true
    if (this.checking) return
    this.dirty = false
    this.checking = true
    const generation = this.generation
    void this.read(generation).catch(() => {
      if (this.generation === generation) this.publish({ state: 'unavailable' })
    }).finally(() => {
      this.checking = false
      if (this.dirty) this.refresh()
    })
  }

  reset() {
    this.generation++
    this.publish({ state: 'loading' })
  }

  private publish(result: PopupNotificationResult, account: PopupAccount | null = null) {
    this.showToolbarDot(result.state === 'ready' && result.items.length > 0)
    const stored: StoredPopupNotifications = { result, storageKey: account?.storageKey ?? null, at: Date.now() }
    void Promise.resolve()
      .then(() => browser.storage.session.set({ [POPUP_NOTIFICATIONS_KEY]: stored }))
      .catch(() => console.warn('[popup] notifications could not be stored'))
  }

  private async read(generation: number) {
    const account = await this.account()
    if (this.generation !== generation) return
    if (!account) {
      this.publish({ state: 'signed-out' })
      return
    }

    let state = await this.state(account)
    let result = await this.bridge.popupNotifications(account.userKey, state)
    if (this.generation !== generation || (await this.account())?.storageKey !== account.storageKey) return
    if (result?.checkpoint && !state) {
      const checkpoint = result.checkpoint
      if (await this.write(account, old => old ?? clearPopupInbox(undefined, { ...checkpoint, seenAt: Math.min(this.startedAt, checkpoint.seenAt) }))) {
        state = await this.state(account)
        result = await this.bridge.popupNotifications(account.userKey, state)
      }
    }
    if ((await this.account())?.storageKey !== account.storageKey || this.generation !== generation) return

    if (!result) {
      this.publish({ state: 'unavailable' })
    } else if (!result.hasSynced || result.userKey !== account.userKey || !result.subscriptions || !result.saves) {
      this.publish({ state: 'loading' })
    } else {
      this.publish({ state: 'ready', items: selectPopupNotifications(result.subscriptions, result.saves) }, account)
    }
  }

  /** Opens a notification the popup displayed; returns false when it is no longer the current account's. */
  async openNotification(message: { kind?: unknown; id?: unknown; throughAt?: unknown }, checkLogin: (unauthorizedToken?: string) => Promise<boolean>) {
    try {
      if (!(await checkLogin())) return true
      const stored = (await browser.storage.session.get(POPUP_NOTIFICATIONS_KEY))[POPUP_NOTIFICATIONS_KEY] as StoredPopupNotifications | undefined
      const item = stored?.result.state === 'ready' ? stored.result.items.find(candidate => candidate.id === message.id && candidate.kind === message.kind) : undefined
      const account = await this.account()
      if (!item || !account || stored?.storageKey !== account.storageKey) return false
      let selected = item
      if (item.kind === 'subscription') {
        const throughAt = message.throughAt
        if (typeof throughAt !== 'string' || !Number.isFinite(Date.parse(throughAt)) || Date.parse(throughAt) > Date.parse(item.throughAt)) return false
        selected = { ...item, throughAt }
      }
      const token = await this.session.getToken()
      const opened = await this.open(account, selected)
      if (opened === 'auth-required') return !(await checkLogin(token ?? undefined))
      return opened || !(await checkLogin())
    } finally {
      this.refresh()
    }
  }
  private async open(account: PopupAccount, item: PopupNotification): Promise<boolean | 'auth-required'> {
    if ((await this.account())?.storageKey !== account.storageKey) return false
    const saved = item.kind === 'save'
      ? await this.write(account, state => state && dismissPopupSave(state, item.id))
      : await this.bridge.readPopupSubscription(account.userKey, item.id, item.throughAt)
    if (saved === 'auth-required') return saved
    if (!saved || (await this.account())?.storageKey !== account.storageKey) return false
    const path = item.kind === 'save' ? 'b' : 'c'
    await browser.tabs.create({ url: new URL(`/${path}/${encodeURIComponent(item.id)}`, process.env.PUBLIC_BASE_URL).href })
    return true
  }
}
