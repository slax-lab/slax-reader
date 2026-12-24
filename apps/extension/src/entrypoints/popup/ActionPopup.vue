<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import NotificationText from './NotificationText.vue'
import SaveBorderBeam from './SaveBorderBeam.vue'
import DotLoading from '@/components/DotLoading.vue'
import PdfPermissionGuide from '@/components/PdfPermissionGuide.vue'

import type { ActionPopupActionResponse, ActionPopupBookmark, ActionPopupNotificationsSnapshot } from '@/config/message'
import { ACTION_POPUP_NOTIFICATIONS_KEY, PDF_OPERATIONS_KEY } from '@/config/message'

import { $t, getExtensionLocale } from '@/utils/locale'
import { initializeLocaleClient } from '@/utils/localeClient'
import { pdfBasename } from '@/utils/pdfFile'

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
const pdf = computed(() => bookmark.value.state === 'pdf' ? bookmark.value : undefined)
const stage = computed(() => pdf.value?.stage)
const savingPdf = computed(() => ['preparing', 'reading', 'uploading'].includes(stage.value || ''))
const pdfSubmitted = computed(() => stage.value === 'queued')
const primaryState = computed(() => {
  if (savingPdf.value) return 'saving'
  if (stage.value === 'queued') return 'saved'
  return bookmark.value.state
})
const help = computed(() => {
  if (!stage.value || stage.value === 'permission') return ''
  if (stage.value === 'uploading') return $t(source?.url.startsWith('file:') ? 'pdf_save.upload_file' : 'pdf_save.submit_url')
  return $t(`pdf_save.${stage.value}`)
})
const fadeSaveStatus = ref(false)
watch(primaryState, (state, previous) => {
  fadeSaveStatus.value = (previous === 'saving' && state === 'saved') || (previous === 'saved' && state === 'readable')
})
const saveDisabled = computed(() => working.value || stage.value === 'unsupported' || !['unsaved', 'readable', 'lookup-failed', 'pdf'].includes(primaryState.value))
const saveLabel = computed(() => {
  if (savingPdf.value) return $t('action_popup.saving')
  if (stage.value === 'queued') return $t('pdf_save.submitted')
  if (stage.value === 'permission') return $t('pdf_save.settings')
  if (stage.value === 'labs') return $t('open_labs_in_settings')
  if (stage.value === 'login') return $t('pdf_save.sign_in')
  if (stage.value === 'unsupported') return $t('action_popup.unsupported_page')
  if (stage.value) return $t('pdf_save.retry')
  if (bookmark.value.state === 'lookup-failed') return $t('action_popup.retry_bookmark_lookup')
  if (bookmark.value.state === 'saving') return $t('action_popup.saving')
  if (bookmark.value.state === 'saved') return $t('action_popup.already_saved')
  if (bookmark.value.state === 'current-reader') return $t('action_popup.already_saved')
  return $t(bookmark.value.state === 'readable' ? 'action_popup.open_bookmark' : 'action_popup.save')
})
let source: { tabId: number; url: string } | undefined
let bookmarkRead = 0
let runningLookup = 0
let lookupQueued = false
let feedbackTimer: ReturnType<typeof setTimeout> | undefined
let accountKey: string | null = null
let toolbarAcknowledgementPending = false
let notificationRevision = 0
let disposed = false

function track(action: 'view' | 'save' | 'open-bookmark' | 'open-inbox' | 'open-notification') {
  if (!accountKey) return
  void browser.runtime.sendMessage({ target: 'action-popup', method: 'track', action, accountKey, occurredAt: Date.now() }).catch(() => {})
}

const reminder = computed(() => {
  if (result.value.state !== 'ready') return undefined
  const first = result.value.items[0]
  if (opening.value && first?.kind === opening.value.kind && first.id === opening.value.id) return undefined
  return first
})
const pageTitle = ref('')
const title = computed(() => ('title' in bookmark.value && bookmark.value.title) || pageTitle.value)

async function activeSource() {
  if (source) return source
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  pageTitle.value = tab?.url?.startsWith('file:') ? pdfBasename(tab.url, true) : tab?.title || tab?.url || ''
  if (tab?.id != null && tab.url) source = { tabId: tab.id, url: tab.url }
  return source
}

function showSaved() {
  // Keep the acknowledgement visible when sync has already caught up.
  bookmark.value = { state: 'saved' }
  feedbackTimer = setTimeout(() => {
    feedbackTimer = undefined
    void refreshBookmark()
  }, 600)
}

async function refreshBookmark({ interactive = false, replace = interactive }: { interactive?: boolean; replace?: boolean } = {}) {
  if (disposed || working.value || feedbackTimer) return
  if (!replace && runningLookup && runningLookup === bookmarkRead) {
    // Restarting would discard an answer that is about to arrive.
    lookupQueued = true
    return
  }
  const version = ++bookmarkRead
  runningLookup = version
  lookupQueued = false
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
    if (response.bookmark?.state === 'readable' && bookmark.value.state === 'pdf' && savingPdf.value && tab.url.startsWith('file:')) {
      showSaved()
    } else if (response.bookmark) bookmark.value = response.bookmark
    else if (bookmark.value.state === 'saving') bookmark.value = { state: 'unsaved' }
  } catch {
    // A temporary lookup failure shouldn't reset feedback for an accepted save.
  } finally {
    if (runningLookup === version) runningLookup = 0
    if (!disposed && version === bookmarkRead) {
      if (lookupQueued) void refreshBookmark()
      else if (bookmark.value.state === 'checking') bookmark.value = { state: 'lookup-failed' }
    }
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
  if (accountKey !== snapshot.accountKey && !working.value) bookmark.value = { state: 'checking' }
  accountKey = snapshot.accountKey
  result.value = snapshot.result
  void refreshBookmark({ replace: true })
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
  if (area === 'session' && changes[PDF_OPERATIONS_KEY] && (pdf.value || bookmark.value.state === 'saving' || bookmark.value.state === 'checking')) void refreshBookmark({ replace: true })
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
    const tab = await activeSource().catch(() => undefined)
    const response = (await browser.runtime.sendMessage({ target: 'action-popup', method: 'open', ...tab })) as {
      redirected?: boolean
      bookmark?: ActionPopupBookmark
      accountKey?: string | null
      toolbarCandidates?: PopupNotificationTarget[]
    } | undefined
    if (response?.redirected) {
      window.close()
      return
    }
    accountKey = response?.accountKey ?? null
    toolbarCandidates = response?.toolbarCandidates
    // The page can navigate while the popup opens.
    source = undefined
    const current = await activeSource()
    if (response?.bookmark && current?.tabId === tab?.tabId && current?.url === tab?.url) bookmark.value = response.bookmark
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

async function cancelPdf() {
  if (!pdf.value || !source) return
  const response = await browser.runtime.sendMessage({
    target: 'action-popup', method: 'cancel-pdf', ...source, operation: pdf.value.operation
  })
  if (!response?.ok) await refreshBookmark()
}

function onPrimaryAction() {
  if (stage.value === 'permission') {
    const scheme = navigator.userAgent.includes('Edg/') ? 'edge' : 'chrome'
    void browser.tabs.create({ url: scheme + '://extensions/?id=' + browser.runtime.id })
    return
  }
  if (stage.value === 'labs' || stage.value === 'login') {
    void browser.tabs.create({ url: stage.value === 'labs' ? labsUrl : process.env.PUBLIC_BASE_URL + '/login?from=extension' })
    return
  }
  if (bookmark.value.state === 'lookup-failed') {
    source = undefined
    bookmark.value = { state: 'checking' }
    void refreshBookmark({ interactive: true })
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
      if (response.bookmark.state === 'saved') showSaved()
      else bookmark.value = response.bookmark
    } else window.close()
  } catch {
    if (disposed || version !== bookmarkRead) return
    bookmark.value = previousBookmark
    failure.value = actionFailure
  } finally {
    if (version === bookmarkRead) {
      working.value = false
      if (pdf.value || (failure.value && bookmark.value.state === 'checking')) void refreshBookmark()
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
    <header class="brand">Slax Reader</header>
    <section class="page-card">
      <div class="page-heading">
        <span class="i-ic-outline-language icon" aria-hidden="true" />
        <span class="page-title" :title="title">{{ title }}</span>
      </div>
      <section v-if="stage === 'permission'" class="permission">
        <h1>{{ $t('pdf_save.permission_title') }}</h1>
        <PdfPermissionGuide />
      </section>
      <div v-if="bookmark.state === 'checking'" class="action-primary action-primary-checking" role="status">
        <span class="sr-only">{{ $t('action_popup.checking_bookmark') }}</span>
        <span class="lookup-spinner" aria-hidden="true" />
      </div>
      <button v-else class="action action-primary" type="button" :disabled="saveDisabled" @click="onPrimaryAction">
        <span class="sr-only" :aria-live="help ? 'off' : 'polite'">{{ saveLabel }}</span>
        <Transition name="save-status" :mode="fadeSaveStatus ? 'out-in' : 'default'" :css="fadeSaveStatus">
          <span :key="primaryState" class="action-primary-content" :class="{ 'action-primary-pdf-submitted': pdfSubmitted }" :data-state="primaryState" aria-hidden="true">
            <template v-if="primaryState === 'saving'">
              <SaveBorderBeam />
              <DotLoading class="action-loading" />
            </template>
            <span v-else-if="pdfSubmitted" class="i-solar-check-circle-linear icon" />
            <span v-else-if="bookmark.state === 'unsaved'" class="i-solar-bookmark-linear icon" />
            <span v-if="bookmark.state === 'readable'" class="action-primary-saved">
              <span class="action-primary-label">{{ $t('action_popup.already_saved') }}</span>
              <span class="action-primary-divider" />
              <span class="action-primary-label action-primary-open">{{ saveLabel }}</span>
            </span>
            <span v-else class="action-primary-label">{{ saveLabel }}</span>
            <svg v-if="bookmark.state === 'readable'" class="chevron" viewBox="0 0 3.5 6" aria-hidden="true">
              <path d="M0 0 L3.05710032 2.6203717 C3.26676324 2.80008277 3.29104401 3.11573277 3.11133293 3.32539569 C3.09467058 3.34483509 3.07653972 3.36296595 3.05710032 3.3796283 L0 6" />
            </svg>
          </span>
        </Transition>
      </button>

      <div v-if="pdf" class="pdf-feedback">
        <span role="status">{{ help }}</span>
        <button v-if="savingPdf" class="action" type="button" @click="cancelPdf">{{ $t('pdf_save.cancel') }}</button>
        <button v-else-if="['permission', 'labs', 'login'].includes(pdf.stage)" class="action" type="button" @click="act('save')">
          {{ $t(stage === 'permission' ? 'pdf_save.permission_retry' : 'pdf_save.retry') }}
        </button>
      </div>
      <p v-if="stage === 'queued' || (stage === 'failed' && !source?.url.startsWith('file:'))" class="pdf-help">{{ $t('pdf_save.protected') }}</p>
      <button class="action action-inbox" type="button" :disabled="working" @click="act('open-inbox')">
        {{ $t('action_popup.inbox') }}
        <svg class="chevron" viewBox="0 0 3.5 6" aria-hidden="true">
          <path d="M0 0 L3.05710032 2.6203717 C3.26676324 2.80008277 3.29104401 3.11573277 3.11133293 3.32539569 C3.09467058 3.34483509 3.07653972 3.36296595 3.05710032 3.3796283 L0 6" />
        </svg>
      </button>
      <p v-if="failure" class="status error" role="alert">
        {{ labMessage || $t(failure) }}
        <a v-if="labMessage" :href="labsUrl" target="_blank" rel="noopener">{{ $t('open_labs_in_settings') }}</a>
      </p>
    </section>

    <button v-if="reminder" class="action notification" type="button" :disabled="!!opening" @click="open(reminder)">
      <span class="notification-dot" aria-hidden="true" />
      <NotificationText :item="reminder" />
      <svg class="chevron" viewBox="0 0 3.5 6" aria-hidden="true">
        <path d="M0 0 L3.05710032 2.6203717 C3.26676324 2.80008277 3.29104401 3.11573277 3.11133293 3.32539569 C3.09467058 3.34483509 3.07653972 3.36296595 3.05710032 3.3796283 L0 6" />
      </svg>
    </button>
  </main>
</template>

<style scoped>
:global(html) {
  background: #fcfcfc;
}

:global(body) {
  margin: 0;
}

.action-popup {
  --popup-accent: #b45837;
  --popup-muted: #737373;
  --popup-caption: #999;
  --popup-radius: 8px;
  --popup-primary: #1a1a1a;
  --popup-disabled-surface: #99999914;
  --popup-disabled-text: #4d4d4d99;
  --popup-divider: #00000014;
  --popup-reminder-subject: #4d4d4d;
  --popup-reminder-accent: #e4b894;
  box-sizing: border-box;
  width: 360px;
  padding: 16px 14px 12px 12px;
  color: var(--popup-primary);
  font: 14px/20px 'PingFang SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.permission {
  --collect-tint: #f5f5f5;
  --collect-text: var(--popup-primary);
  --collect-border: #00000014;
  --collect-surface: white;
}

.permission h1 {
  margin: 0;
  font-size: 15px;
}

.pdf-feedback,
.pdf-help {
  margin: 0;
  color: var(--popup-muted);
  font-size: 13px;
  line-height: 18px;
}

.pdf-feedback {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pdf-feedback .action {
  flex: none;
  min-height: 32px;
  padding-inline: 4px;
  color: var(--popup-accent);
}

.brand {
  margin: 0 8px 16px;
  color: var(--popup-caption);
  font-size: 12px;
  line-height: 17px;
}

.page-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  padding: 15px 15px 12px;
  border: 1px solid #00000014;
  border-radius: var(--popup-radius);
  background: white;
  box-shadow: 0 4px 8px #0000000a;
}

.page-heading {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0 -4px 8px;
  color: #333;
  font-weight: 500;
  min-height: 20px;
}

.page-title {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.action {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border: 0;
  padding: 0;
  border-radius: var(--popup-radius);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.action-primary,
.action-inbox {
  min-height: 40px;
}

.action-primary-checking {
  display: grid;
  place-items: center;
  color: var(--popup-muted);
}

.lookup-spinner {
  width: 14px;
  height: 14px;
  box-sizing: border-box;
  border: 2px solid transparent;
  border-top-color: currentColor;
  border-right-color: currentColor;
  border-radius: 50%;
  animation: lookup-spin 700ms linear infinite;
}

@keyframes lookup-spin {
  to {
    transform: rotate(360deg);
  }
}

.action-primary-content {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: inherit;
  border-radius: inherit;
  color: var(--popup-muted);
  font-weight: 500;
}

.action-primary-content:is([data-state='saved'], [data-state='current-reader'], [data-state='readable']) {
  background: var(--popup-disabled-surface);
  color: var(--popup-disabled-text);
  font-weight: 400;
}

.action-primary-content.action-primary-pdf-submitted {
  background: transparent;
  color: var(--popup-accent);
  font-weight: 500;
}

.action-primary-content[data-state='readable'] {
  padding-inline-start: 11.5px;
}

.action-primary-saved {
  display: flex;
  align-items: center;
  gap: 10px;
}

.action-primary-divider {
  flex: none;
  width: 1px;
  height: 12px;
  background: var(--popup-divider);
}

.action-primary-open {
  color: var(--popup-accent);
}

.action-primary-content[data-state='saving'] {
  position: relative;
  isolation: isolate;
  background: var(--popup-primary);
  color: white;
}

.action-primary:enabled .action-primary-content:is([data-state='unsaved'], [data-state='lookup-failed'], [data-state='pdf']) {
  background: var(--popup-primary);
  color: white;
}

.action-inbox {
  gap: 8px;
  padding-inline-start: 11.5px;
  border: 1px solid #0000000d;
  background: white;
}

.chevron {
  display: block;
  flex: none;
  width: 3.5px;
  height: 6px;
  overflow: visible;
  fill: none;
  stroke: currentColor;
  stroke-width: 1;
  stroke-linecap: round;
}

.action-inbox .chevron {
  color: #999;
}

.action-primary-content[data-state='readable'] .chevron {
  color: #999;
}

.action:enabled:hover,
.action:enabled:active {
  background: #f5f5f5;
}

.action-primary:enabled:hover .action-primary-content:is([data-state='unsaved'], [data-state='lookup-failed'], [data-state='pdf']) {
  background: #333;
}

.action-primary:enabled:hover .action-primary-content[data-state='readable'] {
  background: #99999924;
}

.action:focus-visible {
  outline: 2px solid var(--popup-accent);
  outline-offset: 2px;
}

.action:disabled {
  cursor: default;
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

.action-loading,
.action-primary-label {
  position: relative;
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

  .lookup-spinner,
  .action-loading :deep(.dot) {
    animation: none;
  }
}

.icon {
  width: 16px;
  height: 16px;
  flex: none;
}

.action-primary-content[data-state='unsaved'] .icon {
  width: 14px;
  height: 14px;
}

.notification {
  width: 100%;
  margin: 16px 1px 4px;
  padding: 4px 8px;
  gap: 0;
  color: var(--popup-accent);
  font-size: 13px;
  line-height: 18px;
}

.notification-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-inline-end: 8px;
  border-radius: 50%;
  background: var(--popup-reminder-accent);
}

.notification .chevron {
  margin-inline-start: 12px;
  color: var(--popup-reminder-accent);
}

.error {
  margin: 0;
  color: #a33333;
}

.error a {
  display: block;
  color: inherit;
}
</style>
