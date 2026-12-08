import { ACTION_POPUP_NOTIFICATIONS_KEY, type ActionPopupNotificationsSnapshot } from '@/config/message'

import type { BridgeService } from './bridgeService'
import { getSessionAccountKey, getTokenIdentityKeys, type SessionService } from './sessionService'
import type { PopupBookmarkCheckpoint, PopupNotification, PopupNotificationResult, PopupNotificationTarget, PopupSaveNotification, PopupSaveState, PopupSubscriptionNotification } from '@commons/frontend-types/frontend'

export function clearPopupInbox(state: PopupSaveState | undefined, checkpoint: PopupBookmarkCheckpoint): PopupSaveState {
  if (state && checkpoint.seenAt <= state.inboxSeenAt) return state

  const dismissed = new Set(state?.dismissedIds)
  if (state) {
    const pending = new Set(state.pendingAtInboxIds)
    for (const row of checkpoint.ready) {
      if (row.createdAt > state.inboxSeenAt || pending.has(row.id)) dismissed.add(row.id)
    }
  }
  return {
    inboxSeenAt: checkpoint.seenAt,
    pendingAtInboxIds: checkpoint.pendingIds.filter(id => !dismissed.has(id)),
    dismissedIds: [...dismissed]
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

const TOOLBAR_WATCH_ID = 'toolbar-notifications'
type PopupAccount = { userKey: string; storageKey: string }
const toolbarAcknowledgementKey = (accountKey: string) => `popup-toolbar-acknowledged:${accountKey}`

export async function getPopupAccountStorageKey(token: string): Promise<string | null> {
  const account = await getSessionAccountKey(token)
  return account ? `popup-inbox:${new URL(process.env.PUBLIC_BASE_URL || '').origin}:${account}` : null
}

export class PopupNotifications {
  private writes: Promise<unknown> = Promise.resolve()
  private publication = Promise.resolve()
  private revision?: number
  private stateRevision = 0
  private readonly startedAt = Date.now()
  private watching = false
  private checking = false
  private dirty = false
  private generation = 0

  constructor(
    private session: Pick<SessionService, 'hasSession' | 'getToken'>,
    private bridge: Pick<BridgeService, 'startPopupWatch' | 'stopPopupWatch' | 'popupNotifications' | 'readPopupSubscription'>,
    private showToolbarDot: (hasUnread: boolean) => void
  ) {}

  private async account(): Promise<PopupAccount | null> {
    if (!(await this.session.hasSession())) return null
    const token = await this.session.getToken()
    if (!token) return null
    const [userKey] = getTokenIdentityKeys(token)
    const storageKey = await getPopupAccountStorageKey(token)
    if (!userKey || !storageKey) return null
    return { userKey, storageKey }
  }

  private async state(account: PopupAccount): Promise<PopupSaveState | undefined> {
    return (await browser.storage.local.get(account.storageKey))[account.storageKey] as PopupSaveState | undefined
  }

  private async snapshot(): Promise<ActionPopupNotificationsSnapshot | undefined> {
    return (await browser.storage.session.get(ACTION_POPUP_NOTIFICATIONS_KEY))[ACTION_POPUP_NOTIFICATIONS_KEY] as ActionPopupNotificationsSnapshot | undefined
  }

  private write(account: PopupAccount, update: (old: PopupSaveState | undefined) => PopupSaveState | undefined) {
    const next = this.writes.then(async () => {
      if ((await this.account())?.storageKey !== account.storageKey) return undefined
      const old = await this.state(account)
      const updated = update(old)
      if (!updated) return undefined
      if (old !== updated) {
        await browser.storage.local.set({ [account.storageKey]: updated })
        this.stateRevision++
      }
      return updated
    })
    this.writes = next.catch(() => undefined)
    return next
  }

  async inbox(checkpoint: PopupBookmarkCheckpoint) {
    const account = await this.account()
    if (!account || checkpoint.userKey !== account.userKey) return
    const state = await this.write(account, old => clearPopupInbox(old, checkpoint))
    if (!state) return
    const dismissed = new Set(state.dismissedIds)
    await this.removeFromSnapshot(account, item => item.kind === 'save' && dismissed.has(item.id))
    this.refresh()
  }

  refresh(watchId?: string) {
    if (watchId && watchId !== TOOLBAR_WATCH_ID) return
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
    this.watching = false
    this.showToolbarDot(false)
    this.publish({ state: 'loading' })
  }

  bridgeReady() {
    this.watching = false
    this.refresh()
  }

  private async hasUnacknowledgedNotifications(account: PopupAccount | null, result: PopupNotificationResult): Promise<boolean> {
    if (result.state !== 'ready') return false
    if (!account || !result.candidates) return result.items.some(item => item.kind === 'subscription')
    const subscriptions = result.candidates.filter(item => item.kind === 'subscription')
    if (!subscriptions.length) return false

    const key = toolbarAcknowledgementKey(account.storageKey)
    const stored = (await browser.storage.local.get(key).catch(() => ({}))) as Record<string, PopupNotificationTarget[] | undefined>
    const acknowledged = new Map(stored[key]?.filter(item => item.kind === 'subscription').map(item => [item.id, Date.parse(item.throughAt)]))
    return subscriptions.some(item => Date.parse(item.throughAt) > (acknowledged.get(item.id) ?? -1))
  }

  private publish(result: PopupNotificationResult | ((previous?: ActionPopupNotificationsSnapshot) => PopupNotificationResult | undefined), account: PopupAccount | null = null) {
    const generation = this.generation
    const stateRevision = this.stateRevision
    const update = typeof result === 'function'
    this.publication = this.publication.then(async () => {
      const previous = this.revision === undefined || update ? await this.snapshot() : undefined
      this.revision ??= previous?.revision ?? 0
      if (generation !== this.generation || (!update && account && stateRevision !== this.stateRevision)) return
      const next = update ? result(previous) : result
      if (!next) return
      const showDot = await this.hasUnacknowledgedNotifications(account, next)
      if (generation !== this.generation || (!update && account && stateRevision !== this.stateRevision)) return
      const snapshot: ActionPopupNotificationsSnapshot = { accountKey: account?.storageKey ?? null, revision: ++this.revision, result: next }
      await browser.storage.session.set({ [ACTION_POPUP_NOTIFICATIONS_KEY]: snapshot })
      if (generation === this.generation && (update || !account || stateRevision === this.stateRevision)) {
        this.showToolbarDot(showDot)
      }
    }).catch(() => console.warn('[popup] notification snapshot could not be stored'))
    return this.publication
  }

  private removeFromSnapshot(account: PopupAccount, remove: (item: PopupNotificationTarget) => boolean) {
    return this.publish(previous => {
      if (previous?.accountKey !== account.storageKey || previous.result.state !== 'ready') return
      const { items, candidates } = previous.result
      const remainingItems = items.filter(item => !remove(item))
      const remainingCandidates = candidates?.filter(item => !remove(item))
      if (remainingItems.length === items.length && remainingCandidates?.length === candidates?.length) return
      return { ...previous.result, items: remainingItems, ...(remainingCandidates && { candidates: remainingCandidates }) }
    }, account)
  }

  private async read(generation: number) {
    const account = await this.account()
    if (this.generation !== generation) return
    if (!account) {
      this.publish({ state: 'signed-out' })
      return
    }
    if (!this.watching) {
      const started = await this.bridge.startPopupWatch(TOOLBAR_WATCH_ID)
      if (this.generation !== generation) {
        if (started) await this.bridge.stopPopupWatch(TOOLBAR_WATCH_ID)
        return
      }
      if (!started) {
        this.publish({ state: 'unavailable' }, account)
        return
      }
      this.watching = true
    }

    let stateRevision = this.stateRevision
    let state = await this.state(account)
    let result = await this.bridge.popupNotifications(account.userKey, state)
    if (this.generation !== generation || (await this.account())?.storageKey !== account.storageKey) return
    if (result?.checkpoint && !state) {
      const checkpoint = result.checkpoint
      if (await this.write(account, old => old ?? clearPopupInbox(undefined, { ...checkpoint, seenAt: Math.min(this.startedAt, checkpoint.seenAt) }))) {
        stateRevision = this.stateRevision
        state = await this.state(account)
        result = await this.bridge.popupNotifications(account.userKey, state)
      }
    }
    if ((await this.account())?.storageKey !== account.storageKey || this.generation !== generation) return
    if (stateRevision !== this.stateRevision) {
      this.dirty = true
      return
    }

    if (!result) {
      this.watching = false
      this.publish({ state: 'unavailable' }, account)
    } else if (!result.hasSynced || result.userKey !== account.userKey || !result.subscriptions || !result.saves) {
      this.publish({ state: 'loading' }, account)
    } else {
      this.publish({
        state: 'ready',
        items: selectPopupNotifications(result.subscriptions, result.saves),
        ...(result.candidates && { candidates: result.candidates })
      }, account)
    }
  }

  async openPopup(refresh = true): Promise<{ accountKey: string | null; toolbarCandidates?: PopupNotificationTarget[] }> {
    await this.publication
    const account = await this.account()
    const accountKey = account?.storageKey ?? null
    if (!refresh || !accountKey) return { accountKey }
    const snapshot = await this.snapshot()
    this.refresh()
    const toolbarCandidates = snapshot?.accountKey === accountKey && snapshot.result.state === 'ready'
      ? snapshot.result.candidates
      : undefined
    return { accountKey, ...(toolbarCandidates && { toolbarCandidates }) }
  }

  acknowledgeToolbarDot(accountKey: string | null, candidates: PopupNotificationTarget[]) {
    const generation = this.generation
    this.publication = this.publication.then(async () => {
      const account = await this.account()
      if (!account || account.storageKey !== accountKey || generation !== this.generation) return
      await browser.storage.local.set({ [toolbarAcknowledgementKey(accountKey)]: candidates.filter(item => item.kind === 'subscription') })
      const snapshot = await this.snapshot()
      if (snapshot?.accountKey !== accountKey) return
      const showDot = await this.hasUnacknowledgedNotifications(account, snapshot.result)
      if (generation === this.generation) this.showToolbarDot(showDot)
    }).catch(() => console.warn('[popup] toolbar acknowledgement could not be stored'))
    return this.publication
  }

  async openNotification(
    message: { accountKey?: unknown; kind?: unknown; id?: unknown; throughAt?: unknown },
    checkLogin: (unauthorizedToken?: string) => Promise<boolean>
  ): Promise<boolean> {
    try {
      if (!(await checkLogin())) return true
      const account = await this.account()
      if (!account || message.accountKey !== account.storageKey) return false
      const { kind, id, throughAt } = message
      if (typeof id !== 'string' || !id) return false
      // The caller is the verified popup. Keep the selected target even if a refresh has reordered the slots.
      let target: PopupNotificationTarget
      if (kind === 'save') target = { kind, id }
      else if (kind === 'subscription' && typeof throughAt === 'string' && Number.isFinite(Date.parse(throughAt))) target = { kind, id, throughAt }
      else return false
      const token = await this.session.getToken()
      const opened = await this.open(account, target)
      if (opened === 'auth-required') return !(await checkLogin(token ?? undefined))
      return opened || !(await checkLogin())
    } finally {
      this.refresh()
    }
  }

  private async open(account: PopupAccount, item: PopupNotificationTarget): Promise<boolean | 'auth-required'> {
    if ((await this.account())?.storageKey !== account.storageKey) return false
    const saved = item.kind === 'save'
      ? await this.write(account, state => state && (state.dismissedIds.includes(item.id) ? state : dismissPopupSave(state, item.id)))
      : await this.bridge.readPopupSubscription(account.userKey, item.id, item.throughAt)
    if (saved === 'auth-required') return saved
    if (!saved) return false
    if (item.kind === 'subscription') this.stateRevision++
    await this.removeFromSnapshot(account, candidate => candidate.id === item.id && candidate.kind === item.kind
      && (candidate.kind === 'save' || (item.kind === 'subscription' && Date.parse(candidate.throughAt) <= Date.parse(item.throughAt))))
    if ((await this.account())?.storageKey !== account.storageKey) return false
    const path = item.kind === 'save' ? '/' : '/?filter=inbox'
    const url = new URL(path, process.env.PUBLIC_BASE_URL)
    if (item.kind === 'subscription') url.searchParams.set('sub_code', item.id)
    await browser.tabs.create({ url: url.href })
    return true
  }
}
