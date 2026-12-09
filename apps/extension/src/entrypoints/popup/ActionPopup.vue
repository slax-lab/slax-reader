<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import NotificationText from './NotificationText.vue'
import DotLoading from '@/components/DotLoading.vue'

import { ACTION_POPUP_NOTIFICATIONS_KEY, type ActionPopupActionResponse, type ActionPopupBookmark, type ActionPopupNotificationsSnapshot } from '@/config/message'

import { $t, getExtensionLocale } from '@/utils/locale'
import { initializeLocaleClient } from '@/utils/localeClient'

import type { PopupNotification, PopupNotificationResult, PopupNotificationTarget } from '@commons/frontend-types/frontend'

const locale = initializeLocaleClient()
const visible = ref(false)
const result = ref<PopupNotificationResult>({ state: 'loading' })
const opening = ref<PopupNotification>()
const working = ref(false)
const failure = ref<'action_popup.failed' | 'action_popup.save_failed' | 'action_popup.unsupported_page'>()
const labMessage = ref('')
const labsUrl = `${process.env.PUBLIC_BASE_URL}/user#labs`
const bookmark = ref<ActionPopupBookmark | { state: 'checking' | 'lookup-failed' }>({ state: 'checking' })
const fadeSaveStatus = ref(false)
watch(() => bookmark.value.state, (state, previous) => {
  fadeSaveStatus.value = (previous === 'saving' && state === 'saved') || (previous === 'saved' && state === 'readable')
})
const saveDisabled = computed(() => working.value || !['unsaved', 'readable', 'lookup-failed'].includes(bookmark.value.state))
const saveLabel = computed(() => {
  if (bookmark.value.state === 'lookup-failed') return $t('action_popup.retry_bookmark_lookup')
  if (bookmark.value.state === 'saving') return $t('action_popup.saving')
  if (bookmark.value.state === 'saved') return $t('action_popup.save_accepted')
  if (bookmark.value.state === 'current-reader') return $t('action_popup.already_saved')
  return $t(bookmark.value.state === 'readable' ? 'action_popup.open_bookmark' : 'action_popup.save')
})
let source: { tabId: number; url: string } | undefined
let bookmarkRead = 0
let feedbackTimer: ReturnType<typeof setTimeout> | undefined
let accountKey: string | null = null
let toolbarAcknowledgementPending = false
let notificationRevision = 0
let disposed = false

function track(action: 'view' | 'save' | 'open-bookmark' | 'open-inbox' | 'open-notification') {
  if (!accountKey) return
  void browser.runtime.sendMessage({ target: 'action-popup', method: 'track', action, accountKey, occurredAt: Date.now() }).catch(() => {})
}

const items = computed(() => result.value.state === 'ready'
  ? result.value.items.filter(item => item.kind !== opening.value?.kind || item.id !== opening.value.id)
  : [])

async function activeSource() {
  if (source) return source
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  if (tab?.id != null && tab.url) source = { tabId: tab.id, url: tab.url }
  return source
}

async function refreshBookmark(interactive = false) {
  if (disposed || working.value || feedbackTimer) return
  const version = ++bookmarkRead
  try {
    const tab = await activeSource()
    if (!tab) return
    const response = (await browser.runtime.sendMessage({ target: 'action-popup', method: 'bookmark-state', interactive, ...tab })) as { ok?: boolean; redirected?: boolean; bookmark?: ActionPopupBookmark } | undefined
    if (disposed || version !== bookmarkRead) return
    if (response?.redirected) {
      ++bookmarkRead
      window.close()
      return
    }
    if (!response?.ok) return
    if (response.bookmark) bookmark.value = response.bookmark
    else if (bookmark.value.state === 'saving') bookmark.value = { state: 'unsaved' }
  } catch {
    // A temporary lookup failure shouldn't reset feedback for an accepted save.
  } finally {
    if (!disposed && version === bookmarkRead && bookmark.value.state === 'checking') bookmark.value = { state: 'lookup-failed' }
  }
}

function showSnapshot(snapshot: ActionPopupNotificationsSnapshot | undefined) {
  if (disposed || !snapshot || snapshot.revision <= notificationRevision) return false
  notificationRevision = snapshot.revision
  if (!accountKey || snapshot.accountKey !== accountKey) {
    result.value = { state: 'loading' }
    opening.value = undefined
    return false
  }
  result.value = snapshot.result
  if (snapshot.result.state === 'ready') acknowledgeToolbarDot(snapshot.result.candidates)
  else opening.value = undefined
  return true
}

async function verifySnapshotAccount(snapshot: ActionPopupNotificationsSnapshot) {
  const response = await browser.runtime.sendMessage({ target: 'action-popup', method: 'open', passive: true }).catch(() => undefined) as { accountKey?: string | null } | undefined
  if (disposed || notificationRevision !== snapshot.revision || response?.accountKey !== snapshot.accountKey) return
  toolbarAcknowledgementPending = false
  accountKey = snapshot.accountKey
  result.value = snapshot.result
  void refreshBookmark()
}

function acknowledgeToolbarDot(candidates: PopupNotificationTarget[] | undefined) {
  if (!toolbarAcknowledgementPending || !accountKey || !candidates) return
  toolbarAcknowledgementPending = false
  const openedAccountKey = accountKey
  void nextTick(() => {
    if (disposed || accountKey !== openedAccountKey) return
    void browser.runtime.sendMessage({
      target: 'action-popup', method: 'acknowledge-toolbar-dot', accountKey: openedAccountKey, candidates
    }).catch(() => {})
  })
}

const onStorageChanged = (changes: Record<string, Browser.storage.StorageChange>, area: string) => {
  const change = changes[ACTION_POPUP_NOTIFICATIONS_KEY]
  if (area !== 'session' || !change) return
  const snapshot = change.newValue as ActionPopupNotificationsSnapshot | undefined
  if (!snapshot || snapshot.revision <= notificationRevision) return
  if (showSnapshot(snapshot)) void refreshBookmark()
  else if (snapshot.accountKey || snapshot.result.state !== 'unavailable') {
    ++bookmarkRead
    bookmark.value = { state: snapshot.result.state === 'signed-out' ? 'lookup-failed' : 'checking' }
    working.value = false
    failure.value = undefined
    labMessage.value = ''
    clearTimeout(feedbackTimer)
    feedbackTimer = undefined
    if (snapshot.accountKey) void verifySnapshotAccount(snapshot)
  }
}

onMounted(async () => {
  let toolbarCandidates: PopupNotificationTarget[] | undefined
  try {
    const response = (await browser.runtime.sendMessage({ target: 'action-popup', method: 'open' })) as {
      redirected?: boolean
      accountKey?: string | null
      toolbarCandidates?: PopupNotificationTarget[]
    } | undefined
    if (response?.redirected) {
      window.close()
      return
    }
    accountKey = response?.accountKey ?? null
    toolbarCandidates = response?.toolbarCandidates
  } catch {
    // The actions can still check the session if the worker restarted during opening.
  }
  if (disposed) return
  visible.value = true
  toolbarAcknowledgementPending = !!accountKey
  acknowledgeToolbarDot(toolbarCandidates)
  void nextTick(() => {
    if (!disposed) track('view')
  })
  browser.storage.onChanged.addListener(onStorageChanged)
  void browser.storage.session.get(ACTION_POPUP_NOTIFICATIONS_KEY).then(stored => {
    const snapshot = stored[ACTION_POPUP_NOTIFICATIONS_KEY] as ActionPopupNotificationsSnapshot | undefined
    if (!snapshot || snapshot.revision <= notificationRevision || disposed) return
    if (!showSnapshot(snapshot) && snapshot.accountKey) void verifySnapshotAccount(snapshot)
  }).catch(() => {})
  void refreshBookmark()
})
onUnmounted(() => {
  disposed = true
  clearTimeout(feedbackTimer)
  browser.storage.onChanged.removeListener(onStorageChanged)
  locale.dispose()
})

function onPrimaryAction() {
  if (bookmark.value.state === 'lookup-failed') {
    source = undefined
    bookmark.value = { state: 'checking' }
    void refreshBookmark(true)
    return
  }
  void act(bookmark.value.state === 'readable' ? 'open-bookmark' : 'save')
}

async function act(method: 'save' | 'open-inbox' | 'open-bookmark') {
  if (working.value) return
  track(method)
  working.value = true
  failure.value = undefined
  labMessage.value = ''
  const version = ++bookmarkRead
  const actionAccount = accountKey
  const previousBookmark = bookmark.value
  const actionFailure = method === 'save' ? 'action_popup.save_failed' : 'action_popup.failed'
  if (method === 'save') bookmark.value = { state: 'saving' }
  try {
    const message = { target: 'action-popup', method }
    const tab = method === 'open-inbox' ? undefined : await activeSource()
    const response = (await browser.runtime.sendMessage({ ...message, ...tab })) as ActionPopupActionResponse | undefined
    if (response?.redirected && accountKey === actionAccount) {
      window.close()
      return
    }
    if (disposed || version !== bookmarkRead) return
    if (!response?.ok) {
      bookmark.value = response?.bookmark ?? previousBookmark
      labMessage.value = response?.labMessage ?? ''
      failure.value = response?.blockedUrl ? 'action_popup.unsupported_page' : actionFailure
      return
    }
    if (response.bookmark) {
      bookmark.value = response.bookmark
      if (!disposed && response.bookmark.state === 'saved') {
        // Keep the acknowledgement visible when sync has already caught up.
        feedbackTimer = setTimeout(() => {
          feedbackTimer = undefined
          void refreshBookmark()
        }, 600)
      }
    } else if (response.operation) {
      const url = new URL(browser.runtime.getURL('/pdf-save.html'))
      url.searchParams.set('operation', response.operation)
      location.replace(url.href)
    } else window.close()
  } catch {
    if (disposed || version !== bookmarkRead) return
    bookmark.value = previousBookmark
    failure.value = actionFailure
  } finally {
    if (version === bookmarkRead) {
      working.value = false
      if (failure.value && bookmark.value.state === 'checking') void refreshBookmark()
    }
  }
}

async function open(item: PopupNotification) {
  if (opening.value || !accountKey) return
  track('open-notification')
  const clickedAccount = accountKey
  failure.value = undefined
  labMessage.value = ''
  opening.value = item
  const opened = await browser.runtime.sendMessage({
    target: 'action-popup',
    method: 'open-notification',
    accountKey: clickedAccount,
    kind: item.kind,
    id: item.id,
    ...(item.kind === 'subscription' ? { throughAt: item.throughAt } : {})
  }).catch(() => false)
  if (opened === true) {
    window.close()
    return
  }
  if (disposed || accountKey !== clickedAccount || !opening.value) return
  opening.value = undefined
  failure.value = 'action_popup.failed'
}
</script>

<template>
  <main v-if="visible" class="action-popup" :lang="getExtensionLocale()">
    <div v-if="bookmark.state === 'checking'" class="action-primary" aria-hidden="true" />
    <button v-else class="action action-primary" type="button" :disabled="saveDisabled" @click="onPrimaryAction">
      <span class="sr-only" aria-live="polite">{{ saveLabel }}</span>
      <Transition name="save-status" :mode="fadeSaveStatus ? 'out-in' : 'default'" :css="fadeSaveStatus">
        <span :key="bookmark.state" class="action-primary-content" :data-state="bookmark.state" aria-hidden="true">
          <DotLoading v-if="bookmark.state === 'saving'" class="action-loading" />
          <span v-else-if="bookmark.state === 'saved'" class="i-solar-check-circle-linear icon" />
          <span v-else-if="bookmark.state === 'readable'" class="i-solar-arrow-right-up-linear icon" />
          <span v-else-if="bookmark.state === 'unsaved'" class="i-solar-bookmark-linear icon" />
          <span>{{ saveLabel }}</span>
        </span>
      </Transition>
    </button>

    <footer class="popup-footer">
      <section v-if="items.length" class="notifications" :aria-label="$t('action_popup.notifications')">
        <ul class="notification-list">
          <li v-for="item in items" :key="`${item.kind}:${item.id}`">
            <button type="button" class="action notification" :disabled="!!opening" @click="open(item)">
              <span class="notification-source" :class="{ 'source-subscription': item.kind === 'subscription' }" aria-hidden="true">
                <span :class="item.kind === 'save' ? 'i-solar-bookmark-linear' : 'i-solar-user-heart-linear'" class="icon" />
                <span v-if="item.kind === 'save'" class="i-solar-check-linear icon notification-check" />
              </span>
              <NotificationText :item="item" />
            </button>
          </li>
        </ul>
      </section>

      <button class="action action-inbox" type="button" :disabled="working" @click="act('open-inbox')">
        <span class="i-solar-inbox-linear icon" aria-hidden="true" />
        <span>{{ $t('action_popup.inbox') }}</span>
      </button>
      <p v-if="failure" class="status error" role="alert">
        {{ labMessage || $t(failure) }}
        <a v-if="labMessage" :href="labsUrl" target="_blank" rel="noopener">{{ $t('open_labs_in_settings') }}</a>
      </p>
    </footer>
  </main>
</template>

<style scoped>
/* The native bubble supplies the outer edge. Match the Web Inbox light background. */
:global(html) {
  background: #faf8f2;
}

:global(body) {
  margin: 0;
}

/* Web warm-paper roles, owned by this compact Extension action surface. */
.action-popup {
  --popup-text: #2b2520;
  --popup-text-muted: #6f665c;
  --popup-accent: #9a5233;
  --popup-accent-bg: #f1e7d9;
  --popup-border: #e9dfd3;
  --popup-danger: #a33333;
  --popup-gutter: 16px;
  --popup-row-gap: 9px;

  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: 320px;
  padding-block-start: var(--popup-gutter);
  color: var(--popup-text);
  font: 13px/18px Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.action {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: var(--popup-row-gap);
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.action-primary {
  width: calc(100% - 2 * var(--popup-gutter));
  min-height: 52px;
  margin: 0 var(--popup-gutter) 12px;
  border-radius: 10px;
  color: #fff8f2;
  font-size: 14px;
  font-weight: 500;
}

.action-primary-content {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: inherit;
  border-radius: inherit;
  color: var(--popup-text-muted);
}

.action-primary-content:is([data-state='saved'], [data-state='current-reader']) {
  color: var(--popup-accent);
}

.action-primary:not(:disabled) .action-primary-content:is([data-state='unsaved'], [data-state='readable'], [data-state='lookup-failed']) {
  background: var(--popup-accent);
  color: inherit;
  font-weight: 600;
}

.popup-footer {
  border-top: 1px solid var(--popup-border);
  background: #f7f3eb;
}

.action-inbox {
  min-height: 44px;
  justify-content: center;
  padding-inline: 15px;
  border-radius: 0;
  color: #67594d;
  font-weight: 500;
}

.action:not(.action-primary):is(:hover:not(:disabled), :focus-visible) {
  background: var(--popup-accent-bg);
}

.action-primary:is(:hover, :focus-visible):not(:disabled) .action-primary-content:is([data-state='unsaved'], [data-state='readable'], [data-state='lookup-failed']) {
  background: #8a4829;
}

.action:focus-visible {
  outline: 2px solid var(--popup-accent);
  outline-offset: -2px;
}

.action-primary:focus-visible {
  outline-color: currentColor;
  outline-offset: -4px;
}

.action:disabled {
  cursor: default;
  opacity: 0.65;
}

.action-primary:disabled {
  opacity: 1;
}

.save-status-leave-active {
  transition: opacity 100ms ease-in;
}

.save-status-enter-active {
  transition: opacity 150ms ease-out;
}

.save-status-enter-from,
.save-status-leave-to {
  opacity: 0;
}

.action-loading {
  --dot-loading-color: currentColor;
}

@media (prefers-reduced-motion: reduce) {
  .save-status-leave-active,
  .save-status-enter-active {
    transition: none;
  }

  .save-status-enter-from,
  .save-status-leave-to {
    opacity: 1;
  }

  .action-loading :deep(.dot) {
    animation: none;
  }
}

.icon {
  width: 16px;
  height: 16px;
  flex: none;
}

.notifications {
  --popup-notification-inset: 8px;
  --popup-notification-gap: 8px;
  --popup-notification-status: #746c61;
  --popup-source-size: 18px;

  margin: 8px var(--popup-gutter) 4px;
  padding: 2px 4px;
}

.notification-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 1px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.notification-list li + li {
  position: relative;
}

.notification-list li + li::before {
  position: absolute;
  inset-block-start: -1px;
  inset-inline: calc(var(--popup-notification-inset) + var(--popup-source-size) + var(--popup-notification-gap)) 10px;
  block-size: 1px;
  background: var(--popup-border);
  opacity: 0.7;
  content: '';
}

.notification {
  gap: var(--popup-notification-gap);
  min-height: 30px;
  padding: 6px 9px 6px var(--popup-notification-inset);
  border-radius: 5px;
}

.notification:is(:hover:not(:disabled), :focus-visible) {
  --popup-notification-status: var(--popup-text-muted);
}

.notification-source {
  display: grid;
  place-items: center;
  flex: none;
  width: var(--popup-source-size);
  height: var(--popup-source-size);
  color: #6b6156;
}

.notification-source .icon {
  grid-area: 1 / 1;
}

.notification-source .notification-check {
  width: 8px;
  height: 8px;
  margin-block-start: 2px;
}

.source-subscription {
  color: var(--popup-accent);
}

.status {
  margin: 0;
  padding: 6px 15px;
  color: var(--popup-text-muted);
}

.error {
  color: var(--popup-danger);
}

.error a {
  display: block;
  color: inherit;
}
</style>
