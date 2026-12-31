<template>
  <div>
    <SnapshotDetailLayout
      v-if="detail"
      class="bookmark-detail"
      :data-reader-path="readerPath"
      :class="{ 'has-save-action': !isOwner && bookmarkUid, 'has-fork-card': forkCardHeight > 0, 'is-pdf': !!detail.pdf, 'yt-transcript-folded': youtubeArticleReady && !youtubeTranscriptShown, 'podcast-translated': podcastShowsTranslation }"
      :style="{
        '--snapshot-fork-card-offset': forkCardHeight ? `${forkCardHeight + 12}px` : '0px',
        '--snapshot-fork-reading-offset': forkReadingHeight ? `calc(${forkReadingHeight + 12}px + var(--snapshot-fork-fade-reach))` : '0px'
      }"
      @close-panel="onUserPanelChange(null)"
    >
      <template #topbar>
        <SnapshotTopBar>
          <template #left>
            <button class="app-name" :aria-label="$t('common.app.name')" @click="navigateTo('/')">
              <img src="@images/icon-logo-bookmark.png" width="22" height="22" alt="" />
              <span>{{ $t('common.app.name') }}</span>
            </button>
          </template>
          <template #theme-switcher>
            <ClientOnly><ThemeSwitcher /></ClientOnly>
          </template>
          <template #center>
            <!-- Plain text on purpose: clicking or selecting it must never move the reading position. -->
            <span class="topbar-article-title" :class="{ shown: articleContext.titlePast.value }" :aria-hidden="!articleContext.titlePast.value">{{ articleContext.title.value }}</span>
          </template>
          <template #right>
            <ClientOnly>
              <SnapshotArticleInfo
                :source="articleSource"
                :title="articleContext.title.value"
                :headings="articleContext.headings.value"
                :current-index="articleContext.currentIndex.value"
                :fraction="articleContext.fraction.value"
                @jump="articleContext.jumpTo"
              />
            </ClientOnly>
            <ClientOnly>
              <SnapshotForkButton
                v-if="!isOwner && bookmarkUid"
                :key="`${accountGeneration}:${bookmarkUid}`"
                :bookmark-uid="bookmarkUid"
                :viewer-fork-status="detail.viewer_fork_status"
                :ready="detail.viewer_fork_status !== undefined"
                :mobile="isH5"
                :panel-open="activePanel !== null"
                @card-height="updateForkCardHeight"
              />
              <SnapshotTranslationBar
                v-if="translationCandidate && ((subscriptionStatus === 'active' && translationPrepared) || subscriptionStatus === 'inactive')"
                :locked="subscriptionStatus === 'inactive'"
                :status="translationStatus"
                :completion="translationCompletion"
                :mode="translationMode"
                :can-resume="!!translationResume"
                :language="translationLanguage"
                @choose="requestTranslation"
                @stop="showTranslation('original')"
                @resume="resumeTranslation"
                @retry="retryTranslation()"
                @refresh="refreshContent()"
                @upgrade="checkSubscriptionExpired(t('snapshot_translation.pro_description'))"
              />
            </ClientOnly>
            <SnapshotSharePopover :bookmark-uid="bookmarkUid" :can-manage-share="isOwner" :twitter-text="twitterShareText" />
            <div v-if="menuLoading" class="i-svg-spinners:90-ring w-1em text-txt"></div>
            <SnapshotMoreMenu v-else-if="moreMenuActions.length" :actions="moreMenuActions" @action="moreMenuClick" />
          </template>
        </SnapshotTopBar>
      </template>

      <ReaderAppearanceDialog ref="appearanceDialog" :appearance="appearance" @change="setAppearance" />

      <BookmarkArticleLocalFirst
        v-if="detail"
        :key="`${detail.pdf?.document_id ?? 'title'}-${bodyKey}`"
        ref="bookmarkArticle"
        :detail="detail"
        :appearance="appearanceAvailable ? appearance : undefined"
        :invalid-title="invalidTitle"
        :marks="marks"
        :footer-via="footerVia"
        :footer-show-via="!isOwner"
        :footer-collection="footerCollection"
        :translation-mode="translationMode"
        :translation-language="translationLanguage"
        :translation-units="translationUnits"
        :translation-paragraphs="translationParagraphs"
        @translation-visible-targets="setTranslationVisible"
        @translation-retry="retryTranslation"
        :local-first="localFirst"
        :local-database="lateLocalSources?.database ?? undefined"
        :local-tags="!lateLocalSources"
        @local-mark-write="handOverMarksOnLocalWrite"
        @rest-mark-write="recordRestMarkWrite"
        :bookmark-uuid="uuid"
        :local-ready="localReady"
        :is-owner="isOwner"
        :pdf-load-error="!!error"
        @retry-pdf="retryPdfContent"
        @screen-lock-update="screenLockUpdate"
        @chat-bot-quote="onChatBotQuote"
        @open-translation-mark="openExistingComment"
      >
        <template #before-body>
          <BookmarkCaptureRecovery v-if="captureRetryUid" :key="captureRetryUid" :bookmark-uid="captureRetryUid" />
          <ClientOnly>
            <div>
              <PodcastBar
                v-if="isPodcast && bookmarkUid"
                v-model:mode="podcastMode"
                :bookmark-uid="bookmarkUid"
                :body-has-article="podcastBodyHasArticle"
                @translation="podcastTranslation = $event"
                @refresh-body="refreshBody"
              />
              <YoutubeArticleBar
                v-if="youtubeArticleView === 'bar'"
                :bookmark-uid="bookmarkUid"
                :body-has-article="youtubeBodyHasArticle"
                @refresh-body="refreshBody"
                @fallback="youtubeArticleBelow = true"
              />
            </div>
          </ClientOnly>
        </template>
        <template #after-body>
          <ClientOnly>
            <div>
              <PodcastTranslation v-if="podcastShowsTranslation && podcastTranslation" :content="podcastTranslation" />
              <YoutubeAiArticle
                v-if="youtubeArticleView === 'below'"
                :bookmark-uid="bookmarkUid"
                :transcript-shown="youtubeTranscriptShown"
                :has-transcript="youtubeCues.length > 0"
                @ready="youtubeArticleReady = $event"
                @toggle-transcript="youtubeTranscriptPref = !youtubeTranscriptShown"
              />
            </div>
          </ClientOnly>
        </template>
      </BookmarkArticleLocalFirst>

      <template #right-edge-toolbar>
        <!-- visitor 无内容则隐藏整条侧栏 -->
        <SnapshotRightEdgeToolbar v-if="detail && sidePanels.length" :model-value="activePanel" :panel-open="activePanel !== null" :loading-panel="loadingPanel" :panels="sidePanels" @update:model-value="onUserPanelChange" />
      </template>

      <template #bottom-toolbar>
        <div id="snapshot-fork-card" class="snapshot-fork-card" />
        <!-- owner 底栏：面板开时隐藏 -->
        <SnapshotBottomToolbar
          v-if="detail && isOwner"
          v-show="!(isH5 && activePanel)"
          :actions="bottomToolbarActions"
          :panels="sidePanels"
          :active-panel="activePanel"
          :loading-panel="loadingPanel"
          @action="bottomToolbarAction"
          @panel="onBottomPanel"
        />
        <!-- 非 owner 小屏笔记入口 -->
        <ClientOnly>
          <SnapshotMobileNotesEntry
            v-if="detail && !isOwner && isH5 && noteCount > 0"
            v-show="!activePanel"
            :count="noteCount"
            :author="noteOwner.name"
            :avatar="noteOwner.avatar"
            @open="activePanel = 'comment'"
          />
        </ClientOnly>
      </template>

      <template #side-panel>
        <SnapshotSidePanel :keyboard-aware="!!detail?.pdf" v-if="detail" :active-tab="activePanel" :loading-panel="loadingPanel" :panels="sidePanels" :shortcut="sidePanelShortcut" @update:active-tab="onUserPanelChange($event)">
          <template #ai>
            <ClientOnly>
              <!-- overview 仅 owner；outline 用 SSR 数据 -->
              <p v-if="detail.pdf && detail.pdf.text_status !== 'ready'" class="pdf-ai-unavailable" role="status">{{ $t(`pdf.text_${detail.pdf.text_status}`) }}</p>
              <SnapshotSubscriptionStatus v-else-if="!hasOutline && subscriptionStatus !== 'active'" :status="subscriptionStatus" @retry="refreshSubscription" />
              <NuxtErrorBoundary v-else :key="accountGeneration">
                <KeepAlive>
                  <SnapshotAIPanel v-if="activePanel === 'ai'" :pdf="!!detail.pdf" @find-quote="findQuote"
                    :outline-prose="() => bookmarkArticle?.outlineProse()"
                    :reveal-outline-source="translationMode === 'original' ? undefined : revealOriginalForReference"
                    :bookmark-uid="bookmarkUid" :default-outline="detail.outline" :overview-enabled="isOwner"
                    :is-appeared="activePanel === 'ai'" @dismiss="activePanel = null" />
                </KeepAlive>
                <template #error>
                  <div class="panel-load-error">
                    <p class="panel-load-error__message" role="alert">{{ $t('common.tips.interface_load_failed') }}</p>
                    <button class="panel-load-error__action" type="button" @click="reloadNuxtApp()">{{ $t('common.operate.reload_page') }}</button>
                  </div>
                </template>
              </NuxtErrorBoundary>
            </ClientOnly>
          </template>
          <template #transcript>
            <ClientOnly>
              <SnapshotTranscriptPanel :cues="youtubeCues" />
            </ClientOnly>
          </template>
          <template #chat>
            <!-- Chat 仅 owner，组件不挂载 -->
            <p v-if="detail.pdf && detail.pdf.text_status !== 'ready'" class="pdf-ai-unavailable" role="status">{{ $t(`pdf.text_${detail.pdf.text_status}`) }}</p>
            <SnapshotSubscriptionStatus v-if="isOwner && subscriptionStatus !== 'active'" :status="subscriptionStatus" @retry="refreshSubscription" />
            <NuxtErrorBoundary v-if="isOwner && !isSubscriptionExpired && (!detail.pdf || detail.pdf.text_status === 'ready')" :key="accountGeneration">
              <KeepAlive>
                <SnapshotChatPanel v-if="activePanel === 'chat'" ref="chatbot" :bookmark-uid="bookmarkUid"
                  :is-appeared="activePanel === 'chat'" :text-size="appearanceAvailable ? appearance.size : 'standard'"
                  @dismiss="activePanel = null" @find-quote="findQuote" />
              </KeepAlive>
              <template #error>
                <div class="panel-load-error">
                  <p class="panel-load-error__message" role="alert">{{ $t('common.tips.interface_load_failed') }}</p>
                  <button class="panel-load-error__action" type="button" @click="reloadNuxtApp()">{{ $t('common.operate.reload_page') }}</button>
                </div>
              </template>
            </NuxtErrorBoundary>
          </template>
          <template #comment>
            <ClientOnly>
              <div class="comment-panel-wrap">
                <SnapshotCommentList
                  :infos="commentInfos"
                  :active-info-id="activeInfoId"
                  :allow-action="canActOnMarks"
                  :allow-reply="canReplyToMarks"
                  :allow-delete-own-reply="!isOwner"
                  :allow-unhighlight="canActOnMarks"
                  :user-list="marks?.user_list"
                  @card-click="onCommentCardClick"
                  @reply="onCommentReply"
                  @reply-stroke="onReplyStroke"
                  @cancel-highlight="onCancelHighlight"
                  @delete-comment="onDeleteComment"
                />
                <SnapshotCommentComposer
                  :allow-action="canActOnMarks"
                  :allow-reply="canReplyToMarks"
                  :article-selection="bookmarkArticleSelection"
                  :pending-selection="pendingSelection"
                  :pending-quote="pendingQuote"
                  :active-info-id="activeInfoId"
                  :infos="commentInfos"
                  :reply-to-uid="replyToUid"
                  :compose-stroke="composeStroke"
                  :focus-tick="composerFocusTick"
                  @sent="onCommentSent"
                  @cancel-reply="onCancelReply"
                />
              </div>
            </ClientOnly>
          </template>
        </SnapshotSidePanel>
      </template>
    </SnapshotDetailLayout>

    <div v-else-if="recoveringSession" class="error" role="status" aria-live="polite">
      <p>{{ $t('common.operate.loading') }}</p>
    </div>
    <div v-else-if="error" class="error">
      <p>{{ error.statusCode === 404 ? $t('page.bookmarks_detail.error_not_found') : $t('page.bookmarks_detail.error_generic') }}</p>
    </div>
    <SnapshotLocalDetail v-if="lateLocalDatabase" :key="accountGeneration" :database="lateLocalDatabase" :bookmark-uuid="uuid" @ready="onLocalSourcesReady" />
  </div>
</template>

<script lang="ts" setup>
import BookmarkArticleLocalFirst from '@/components/Article/BookmarkArticleLocalFirst.vue'
import SnapshotMobileNotesEntry from '@/components/Snapshot/SnapshotMobileNotesEntry.vue'
import ReaderAppearanceDialog from '~/components/Article/ReaderAppearanceDialog.vue'
import BookmarkCaptureRecovery from '~/components/BookmarkList/BookmarkCaptureRecovery.vue'
import ThemeSwitcher from '~/components/global/ThemeSwitcher.vue'
import SnapshotDetailLayout from '~/components/Layouts/SnapshotDetailLayout.vue'
import SnapshotSidePanel from '~/components/Layouts/SnapshotSidePanel.vue'
import PodcastBar from '~/components/Snapshot/PodcastBar.vue'
import PodcastTranslation from '~/components/Snapshot/PodcastTranslation.vue'
import SnapshotArticleInfo from '~/components/Snapshot/SnapshotArticleInfo.vue'
import SnapshotBottomToolbar, { type BottomToolbarAction } from '~/components/Snapshot/SnapshotBottomToolbar.vue'
import SnapshotCommentComposer from '~/components/Snapshot/SnapshotCommentComposer.vue'
import SnapshotCommentList from '~/components/Snapshot/SnapshotCommentList.vue'
import SnapshotForkButton from '~/components/Snapshot/SnapshotForkButton.vue'
import SnapshotLocalDetail, { type SnapshotLocalSources } from '~/components/Snapshot/SnapshotLocalDetail.vue'
import SnapshotMoreMenu, { type MoreMenuAction } from '~/components/Snapshot/SnapshotMoreMenu.vue'
import SnapshotPanelLoading from '~/components/Snapshot/SnapshotPanelLoading.vue'
import SnapshotRightEdgeToolbar from '~/components/Snapshot/SnapshotRightEdgeToolbar.vue'
import SnapshotSharePopover from '~/components/Snapshot/SnapshotSharePopover.vue'
import SnapshotSubscriptionStatus from '~/components/Snapshot/SnapshotSubscriptionStatus.vue'
import SnapshotTopBar from '~/components/Snapshot/SnapshotTopBar.vue'
import SnapshotTranscriptPanel from '~/components/Snapshot/SnapshotTranscriptPanel.vue'
import SnapshotTranslationBar from '~/components/Snapshot/SnapshotTranslationBar.vue'
import YoutubeAiArticle from '~/components/Snapshot/YoutubeAiArticle.vue'
import YoutubeArticleBar from '~/components/Snapshot/YoutubeArticleBar.vue'

import { eventLog } from '@/utils/analytics'
import { CONTINUE_READING_MAX_PERCENT } from '@/utils/continueReading'
import { extractFirstContentImage } from '@/utils/ogImage'
import { sortBookmarkTags } from '@/utils/tags'
import { youtubeArticleView as pickYoutubeArticleView, youtubeBodyHasArticle as bodyHasYoutubeArticle } from '@/utils/youtubeBody'
import { tokenFingerprint } from '~/utils/accountContext'
import { httpOriginalUrl } from '~/utils/bookmarkSource'
import { pickInitialPanel } from '~/utils/initialPanel'
import type { PdfTitlePreview } from '~/utils/pdfPreview'
import { pdfTitlePreview } from '~/utils/pdfPreview'
import { explicitLanguage, languageLinks } from '~/utils/publicLanguage'
import { cancelReaderRestore, shouldScrollReaderToTop } from '~/utils/readerStartup'
import { getTokenUserId } from '~/utils/sessionOwner'

import { type BookmarkTranslationMode, useBookmarkTranslation } from '@/composables/bookmark/useBookmarkTranslation'
import { useLocalBookmarks } from '@/composables/bookmark/useLocalBookmarks'
import { useLocalMarks } from '@/composables/bookmark/useLocalMarks'
import { useReadingPosition } from '@/composables/useReadingPosition'
import { useSidePanelPreference } from '@/composables/useSidePanelPreference'
import type { MarkDetail, SnapshotBookmarkDetail, SnapshotMetadata } from '@commons/frontend-types/models'
import { isClient, isServer } from '@commons/frontend-utils/is'
import { extractHTMLTextContent } from '@commons/frontend-utils/text'
import type { PowerSyncDatabase } from '@powersync/web'
import type { BookmarkTranslationLanguage } from '@slax-reader/contracts/bookmark-translation'
import { RESTMethodPath } from '@slax-reader/contracts/const'
import type { PodcastTranslation as PodcastTranslationContent } from '@slax-reader/contracts/interface'
import { BookmarkParseStatus } from '@slax-reader/contracts/interface'
import { runArticleSsrProcessors } from '~/components/Article/processors/ssr-runner'
import type { QuoteData } from '~/components/Chat/type'
import CursorToast from '~/components/CursorToast'
import { showLoginModal } from '~/components/Modal'
import type { SnapshotPanelId } from '~/components/Snapshot/panels'
import Toast, { ToastType } from '~/components/Toast'
import { useBookmark } from '~/composables/bookmark/useBookmark'
import { useArticleContext } from '~/composables/useArticleContext'
import { useCommentPanel } from '~/composables/useCommentPanel'
import { isLocallyFirstStar, useFirstStarCollectionCue } from '~/composables/useFirstStarCollectionDiscovery'
import { articleHasKatex, loadKatexStyles } from '~/composables/useKatexStyles'
import { hasReaderProse, useReaderAppearance } from '~/composables/useReaderAppearance'
import { useShareCollectInfo } from '~/composables/useShareCollectInfo'
import { useSnapshotLayout } from '~/composables/useSnapshotLayout'
import type { IconKey } from '~/icons/registry'
import { canTakeOverSnapshotLocally } from '~/local-first/snapshot-local-takeover'
import { localMarksCoverShown, type RestMarkWrites } from '~/local-first/snapshot-mark-handover'
import { useUserStore } from '~/stores/user'

const pendingPanelCode = reactive({ ai: false, chat: false })
const PANEL_CODE_TIMEOUT = 15000
async function loadPanelCode<T>(id: 'ai' | 'chat', load: () => Promise<T>): Promise<T> {
  pendingPanelCode[id] = true
  const timeout = setTimeout(() => { pendingPanelCode[id] = false }, PANEL_CODE_TIMEOUT)
  try {
    return await load()
  } finally {
    clearTimeout(timeout)
    pendingPanelCode[id] = false
  }
}

const SnapshotAIPanel = defineAsyncComponent({ loader: () => loadPanelCode('ai', () => import('~/components/Snapshot/SnapshotAIPanel.vue')), loadingComponent: SnapshotPanelLoading, timeout: PANEL_CODE_TIMEOUT, suspensible: false })
const SnapshotChatPanel = defineAsyncComponent({ loader: () => loadPanelCode('chat', () => import('~/components/Snapshot/SnapshotChatPanel.vue')), loadingComponent: SnapshotPanelLoading, timeout: PANEL_CODE_TIMEOUT, suspensible: false })

const { t, locale } = useI18n()
definePageMeta({ path: '/:lang(en|zh)?/b/:id', key: route => route.path, scrollToTop: shouldScrollReaderToTop })
const account = useAccountContext()
// Page data belongs to the signed-in account: a token rotation or identity re-check for the same account
// must not discard the article being read.
const { accountKey, generation: accountGeneration } = useAccountScopeGeneration(account)
const route = useRoute()
const readerPath = route.path
const uuid = String(route.params.id)

const requestUrl = useRequestURL()
const selfUrl = `${requestUrl.origin}${requestUrl.pathname}`

const ogLocale = locale.value === 'zh' ? 'zh_CN' : 'en_US'
const TWITTER_SITE = '@SlaxReader'

// 快照页副本：noindex 防重复内容
// follow 跟踪合集链接，noarchive 禁缓存
useRobotsRule('noindex, follow, noarchive')

let contentResponseHeaders = new Headers()
let articleProcessDuration: number | undefined
const contentRequestHeaders = import.meta.server ? useRequestHeaders(['cookie', 'authorization']) : undefined
const contentRequestEvent = import.meta.server ? useRequestEvent() : undefined
const fetchContent = useRequestFetch()
const authenticatedSsr = import.meta.server && (!!useCookie(String(useRuntimeConfig().public.COOKIE_TOKEN_NAME)).value || !!contentRequestHeaders?.authorization)
// Only a fingerprint crosses SSR hydration; the rejected credential stays in the cookie.
const rejectedTokenVersion = useState<string | null>(`snapshot-rejected-session-${uuid}`, () => null)

const {
  data: storedPageData,
  error,
  refresh: refreshContent,
  clear: clearContent
} = await useAsyncData(`content-${uuid}`, async () => {
  account.sync()
  const generation = accountGeneration.value
  const owner = accountKey.value
  const requestTokenVersion = tokenFingerprint(getUserToken())
  rejectedTokenVersion.value = null
  const res = await fetchContent<{
    metadata: SnapshotMetadata
    body: string | null
    bodyVersion?: string
  }>(`/api/content/${uuid}`, {
    headers: contentRequestHeaders,
    onResponse({ response }) {
      contentResponseHeaders = new Headers(response.headers)
      if (response.status === 401 && !contentRequestHeaders?.authorization) rejectedTokenVersion.value = requestTokenVersion
    }
  })

  if (import.meta.client && res?.body && res.metadata.type !== 'pdf' && articleHasKatex(res.body)) {
    await loadKatexStyles()
  }

  if (import.meta.server && res?.body) {
    const articleProcessStartedAt = performance.now()
    res.body = await runArticleSsrProcessors(res.body)
    articleProcessDuration = performance.now() - articleProcessStartedAt
  }

  if (import.meta.server) {
    if (contentRequestEvent) contentRequestEvent.context.__snapshotCacheMetadata = res.metadata
    const title = pdfTitlePreview(res.metadata, locale.value)
    if (title) {
      const event = contentRequestEvent
      if (event) {
        event.context.__isOwner = res.metadata.role === 'owner'
        event.context.__ownerUid = res.metadata.user_id == null ? '' : String(res.metadata.user_id)
      }
      // Only the title/type placeholder is serialized for PDF hydration.
      return { metadata: title as SnapshotMetadata, body: null, generation, accountKey: owner }
    }
  }

  if (import.meta.server && !authenticatedSsr && res.metadata) res.metadata = { ...res.metadata, fork: null, viewer_fork_status: res.metadata.viewer_fork_status ?? null }
  return { ...res, generation, accountKey: owner }
})
// A response for another account is never exposed, even before a watcher runs.
const pageData = computed(() => {
  const stored = storedPageData.value
  return stored?.generation === accountGeneration.value && stored.accountKey === accountKey.value ? stored : undefined
})
const { pending: recoveringSession } = useSnapshotSessionRecovery(error, rejectedTokenVersion, route.path)
if (import.meta.server && recoveringSession.value) {
  setResponseStatus(401)
  useResponseHeader('cache-control').value = 'private, no-store'
}


const clientReady = import.meta.client ? new Promise<void>(resolve => onNuxtReady(resolve)) : undefined
const pdfPlaceholder = ref<PdfTitlePreview>()
watch(() => pageData.value?.metadata, metadata => {
  pdfPlaceholder.value = metadata ? pdfTitlePreview(metadata, locale.value) : undefined
}, { immediate: true })

let pdfTextPoll: ReturnType<typeof setTimeout> | undefined
let pdfTextPollCount = 0
watch(() => pageData.value?.metadata?.pdf?.text_status, status => {
  clearTimeout(pdfTextPoll)
  if (import.meta.client && status === 'pending' && pdfTextPollCount++ < 100) {
    pdfTextPoll = setTimeout(async () => {
      await refreshContent().catch(() => {})
      if (pageData.value?.metadata?.pdf?.text_status === 'pending' && pdfTextPollCount++ < 100) schedulePdfTextPoll()
    }, 3000)
  }
}, { immediate: true })
function schedulePdfTextPoll() {
  pdfTextPoll = setTimeout(async () => {
    await refreshContent().catch(() => {})
    if (pageData.value?.metadata?.pdf?.text_status === 'pending' && pdfTextPollCount++ < 100) schedulePdfTextPoll()
  }, 3000)
}
onBeforeUnmount(() => clearTimeout(pdfTextPoll))

if (import.meta.server && useRuntimeConfig().public.slaxEnv !== 'production') {
  const appendServerTiming = (value: string) => {
    const serverTiming = useResponseHeader('server-timing')
    serverTiming.value = serverTiming.value ? `${serverTiming.value}, ${value}` : value
  }

  const contentServerTiming = contentResponseHeaders.get('server-timing')
  if (contentServerTiming) appendServerTiming(contentServerTiming)

  if (articleProcessDuration !== undefined) {
    appendServerTiming(`front_article-process;dur=${Math.max(0, articleProcessDuration).toFixed(1)}`)
  }
}

if (error.value && !recoveringSession.value) {
  throw createError({
    statusCode: (error.value as { statusCode?: number }).statusCode ?? 500,
    statusMessage: 'Content unavailable',
    fatal: true
  })
}

const restMarks = ref<MarkDetail>({ mark_list: [], user_list: {} })
// Marks the reader wrote over REST on this page; the hand-over waits until local rows include them.
const restMarkWrites = shallowRef<RestMarkWrites>({ added: new Set(), deleted: new Set() })
const recordRestMarkWrite = (change: { added?: string; deleted?: string }) => {
  if (localFirst.value) return
  const added = new Set(restMarkWrites.value.added)
  const deleted = new Set(restMarkWrites.value.deleted)
  if (change.added) added.add(change.added)
  if (change.deleted) deleted.add(change.deleted)
  restMarkWrites.value = { added, deleted }
}

const localFirst = ref(false)
const localReady = ref(false)
// Holds the reading-position restore while a deferred owner page decides whether to switch to local data.
const positionReady = ref(true)
// Stops watching for a not-yet-synced bookmark row on a deferred owner page.
let stopWaitingForLocalRow: (() => void) | null = null
onBeforeUnmount(() => stopWaitingForLocalRow?.())
const isOwner = computed(() => (pageData.value?.metadata as { role?: string } | undefined)?.role === 'owner')
const captureRetryUid = computed(() => {
  const metadata = pageData.value?.metadata
  if (!isOwner.value || metadata?.type !== 'article' || metadata.status !== BookmarkParseStatus.FAILED || metadata.trashed_at || metadata.has_fork || !httpOriginalUrl(metadata.target_url)) return ''
  return metadata.bookmark_uuid
})
const shareInfo = useShareCollectInfo()
const showFirstStarCue = useFirstStarCollectionCue()
// A blocking-startup document has its database at setup. A deferred one receives it later and hands it to
// SnapshotLocalDetail, which owns the same queries once the owner checks pass.
const setupLocal = import.meta.client && !recoveringSession.value && isLocalFirstEnabled() ? useLocalBookmarks() : null
const setupLocalSources = setupLocal ? { local: setupLocal, marksQuery: useLocalMarks().watchMarkDetail(uuid, localFirst), row: setupLocal.watchDetail(uuid, localFirst), database: null } : null
const lateLocalSources = shallowRef<SnapshotLocalSources | null>(null)
const lateLocalDatabase = shallowRef<PowerSyncDatabase | null>(null)
const localSources = computed(() => lateLocalSources.value ?? setupLocalSources)
const local = computed(() => localSources.value?.local ?? null)
const localMarksQuery = computed(() => localSources.value?.marksQuery ?? null)
const localRow = computed(() => localSources.value?.row ?? null)
const canActOnMarks = computed(() => isOwner.value)
const nuxtApp = useNuxtApp()
const deferredLocal = import.meta.client && !setupLocal && !recoveringSession.value && nuxtApp.$powersyncDeferred === true

if (import.meta.client) watch(accountGeneration, () => {
  // Preserve the rejected request's error if cookie cleanup cannot complete.
  if (!recoveringSession.value) clearContent()
  pdfPlaceholder.value = undefined
  restMarks.value = { mark_list: [], user_list: {} }
  restMarkWrites.value = { added: new Set(), deleted: new Set() }
  localFirst.value = false
  localReady.value = false
  lateLocalSources.value = null
  lateLocalDatabase.value = null
  lateMarksHandedOver.value = false
  positionReady.value = true
  stopWaitingForLocalRow?.()
  stopWaitingForLocalRow = null
  if (!recoveringSession.value && navigator.onLine) void refreshContent().then(() => initializeClientDetail(false)).catch(() => {})
}, { flush: 'sync' })
const forkCardHeight = ref(0)
const forkReadingHeight = ref(0)

function updateForkCardHeight(height: number, preserveReadingSpace = false) {
  forkCardHeight.value = height
  if (!preserveReadingSpace) forkReadingHeight.value = height
}

const readingPosition = useReadingPosition(uuid, {
  navigation: import.meta.client ? window.__slaxReaderStartup!.navigation : undefined,
  enabled: () => localFirst.value && !detail.value?.pdf,
  ready: () => localReady.value && positionReady.value,
  skipRestore: () => !!route.query.highlight || !!route.hash,
  bodyVersion: () => pageData.value?.bodyVersion,
  captureOverride: headerOffset => {
    if (translationMode.value === 'original') return undefined
    const version = translationInput.value?.body_version
    return version ? bookmarkArticle.value?.translatedReadingPosition(headerOffset, version) ?? null : null
  },
  load: () => local.value?.getReadingPosition(uuid) ?? Promise.resolve(null),
  save: anchor => local.value?.setReadingPosition(uuid, anchor),
  savePercent: percent => {
    if (percent >= CONTINUE_READING_MAX_PERCENT) return local.value?.setReadingPercent(uuid, percent)
  },
  clear: () => local.value?.clearReadingPosition(uuid)
})

// Record the visible reading position before resetting the translation and removing its content.
onBeforeUnmount(() => {
  clearContent()
  clearNuxtState(`snapshot-rejected-session-${uuid}`)
})

// A late switch keeps REST marks until local rows cover them, or until the reader edits marks on this page.
const lateMarksHandedOver = ref(false)
const marks = computed<MarkDetail>(() => {
  const query = localMarksQuery.value
  if (!localFirst.value || !query || query.isLoading.value) return restMarks.value
  if (!lateLocalSources.value || lateMarksHandedOver.value) return query.marks.value
  return localMarksCoverShown(restMarks.value, query.marks.value, restMarkWrites.value) ? query.marks.value : restMarks.value
})
watch(marks, value => {
  if (lateLocalSources.value && value === localMarksQuery.value?.marks.value) lateMarksHandedOver.value = true
})
// A mark written locally on this page must show from the local rows, even while they lag elsewhere.
const handOverMarksOnLocalWrite = () => {
  if (lateLocalSources.value) lateMarksHandedOver.value = true
}

// 窄字段+值短路：archive/star
// 写库时 detail 不翻新，免崩溃
const localHasRow = computed(() => localFirst.value && !!localRow.value?.row.value)
const localTitle = computed<string | null>(() => (localFirst.value ? (localRow.value?.row.value?.m_title ?? null) : null))
const localAlias = computed<string | null>(() => (localFirst.value ? (localRow.value?.row.value?.alias_title ?? null) : null))

const detail = computed<SnapshotBookmarkDetail | null>(() => {
  const meta = (pageData.value?.metadata ?? pdfPlaceholder.value) as SnapshotMetadata | undefined
  if (!meta) return null

  const base = {
    ...meta,
    tags: meta.tags ? sortBookmarkTags(meta.tags) : meta.tags,
    content: pageData.value?.body ?? '',
    marks: marks.value
  } as SnapshotBookmarkDetail
  const translated = meta.title_translations?.[locale.value]
  if (translated && meta.role === 'visitor') return { ...base, title: translated, alias_title: translated }
  if (localHasRow.value) {
    return {
      ...base,
      title: localTitle.value ?? base.title,
      alias_title: localAlias.value ?? base.alias_title
    }
  }
  return base
})

// bookmark_uid 即 user_bookmark_uuid
const bookmarkUid = computed(() => detail.value?.bookmark_uuid ?? '')

if (import.meta.server) {
  const reqEvent = useRequestEvent()
  if (reqEvent) {
    const metadata = pageData.value?.metadata as { role?: string; user_id?: number } | undefined
    reqEvent.context.__isOwner ??= metadata?.role === 'owner'
    reqEvent.context.__ownerUid ??= metadata?.user_id == null ? '' : String(metadata.user_id)
  }
}

// footer 合集归属：所属开启中合集
// 无则 null，SSR 首屏即带
const footerCollection = computed(() => detail.value?.collection ?? null)

// footer 署名：无昵称则回退
const footerVia = computed(() => {
  // 暂时回退为默认署名
  // 恢复昵称改回下方注释
  // const info = detail.value?.user_info
  // return info?.show_userinfo && info?.nick_name ? info.nick_name : ''
  return ''
})

const bookmarkArticle = ref<InstanceType<typeof BookmarkArticleLocalFirst>>()
const chatbot = ref<InstanceType<typeof SnapshotChatPanel>>()

const bookmarkArticleSelection = computed(() => bookmarkArticle.value?.articleSelection ?? null)
const commentInfos = computed(() => bookmarkArticleSelection.value?.markItemInfos?.value ?? [])

const hasLiveComment = (comments: CommentNode[]): boolean => comments.some(comment => !comment.isDeleted || hasLiveComment(comment.children ?? []))
const canReplyToMarks = computed(() => isOwner.value || commentInfos.value.some(info => hasLiveComment(info.comments)))

// 笔记数，与评论徽标同源
type CommentNode = (typeof commentInfos.value)[number]['comments'][number]
const noteCount = computed(() => {
  const countComments = (list: CommentNode[]): number => list.reduce((sum, c) => sum + (c.isDeleted ? 0 : 1) + countComments(c.children ?? []), 0)
  return commentInfos.value.reduce((acc, info) => {
    const n = countComments(info.comments)
    if (n === 0 && info.stroke.length > 0) return acc + 1
    return acc + n
  }, 0)
})

// 作者：优先 user_info
// 回退 marks.user_list
const noteOwner = computed(() => {
  const info = detail.value?.user_info
  const uid = detail.value?.user_id
  const fromList = uid != null ? marks.value?.user_list?.[String(uid)] : undefined
  return {
    name: info?.show_userinfo && info?.nick_name ? info.nick_name : (fromList?.username ?? ''),
    avatar: info?.show_userinfo && info?.avatar ? info.avatar : (fromList?.avatar ?? '')
  }
})

const loadMarks = async () => {
  const generation = accountGeneration.value
  if (!bookmarkUid.value) return
  try {
    // 免登录 mark_list 接口
    const res = await request().get<MarkDetail>({
      url: RESTMethodPath.SHARE_BOOKMARK_MARK_LIST,
      query: { bookmark_uid: bookmarkUid.value }
    })
    if (generation === accountGeneration.value && res) restMarks.value = res
  } catch {
    if (generation === accountGeneration.value) restMarks.value = { mark_list: [], user_list: {} }
  }
}

// SSR 缓存导致 first_comment 可能过期，
// 客户端从 marks 实时派生覆盖
const ownerFirstComment = computed(() => {
  const ownerId = detail.value?.user_id
  if (!ownerId) return detail.value?.first_comment?.trim() || ''
  const ownerMark = marks.value?.mark_list?.find(m => !m.is_deleted && m.user_id === ownerId && m.comment?.trim())
  if (ownerMark) return ownerMark.comment.trim()
  return ''
})

// 初始任务完成闸门
const tasksReady = ref(false)
// 同步卡住兜底
const forceDecide = ref(false)

const activePanel = ref<SnapshotPanelId | null>(null)
const loadingPanel = computed(() => {
  const id = activePanel.value
  return (id === 'ai' || id === 'chat') && pendingPanelCode[id] ? id : null
})
const lastOpenedPanel = ref<SnapshotPanelId | null>(null)
watch(() => account.context.value.accountKey, () => {
  activePanel.value = null
  lastOpenedPanel.value = null
}, { flush: 'sync' })

const { isSubscriptionExpired, subscriptionStatus, checkSubscriptionExpired, refreshSubscription, loginVerify, showAnalyzed, showChatbot, chatBotQuote, showFeedback, screenLockUpdate } = useBookmark({
  chatbot,
  quoteScope: () => accountGeneration.value,
  quoteActive: () => activePanel.value === 'chat',
  typeOptions: () => ({
    type: BookmarkType.Snapshot,
    title: detail.value?.title || '',
    bookmarkUid: bookmarkUid.value,
    targetUrl: detail.value?.target_url
  }),
  initialRequestTask: () => initializeClientDetail(false),
  initialTasksEnabled: !recoveringSession.value,
  // 就绪后决定初始侧栏
  initialTasksCompleted: () => {
    if (!isClient) return
    tasksReady.value = true
    nextTick(() => decideInitialPanel())
    setTimeout(() => {
      forceDecide.value = true
      decideInitialPanel()
    }, 5000)
  }
})

async function initializeClientDetail(refreshIdentity = true) {
  if (!isClient || recoveringSession.value) return
  const generation = accountGeneration.value
  const userStore = useUserStore()
  if (!pageData.value || (pageData.value?.metadata.type === 'pdf' && !pageData.value.metadata.pdf) || (pageData.value?.metadata.has_fork && pageData.value.metadata.fork == null)) {
    await clientReady
    await refreshContent()
    if (error.value) return
  }
  // 划线/评论归属依赖真实 userId
  // upstream 取不到，这里刷新兜底
  // Generation invalidation must not recursively retry a failed profile request.
  if (refreshIdentity && userStore.isLogin && !userStore.userInfo) {
    try {
      await userStore.refreshUserInfo()
    } catch (e) {
      console.error('[b] load user failed:', e)
    }
  }
  if (generation !== accountGeneration.value) return
  if (setupLocal) {
    try {
      const exists = isOwner.value && (await setupLocal.exists(uuid))
      if (generation !== accountGeneration.value) return
      if (exists && isOwner.value) localFirst.value = true
    } catch (e) {
      console.error('[b] local-first takeover failed:', e)
    }
  } else if (deferredLocal && isOwner.value) {
    // REST marks draw now; only the reading-position restore waits for the takeover decision.
    positionReady.value = false
    void decideDeferredTakeover(generation)
  }
  if (generation !== accountGeneration.value) return
  localReady.value = true
  if (!localFirst.value) await loadMarks()
}

const DEFERRED_TAKEOVER_WAIT_MS = 1_500
// A short wait lets a promptly ready database restore the owner's reading position, as on a blocking startup.
async function decideDeferredTakeover(generation: number) {
  const database = await Promise.race([nuxtApp.$powersyncWhenReady(), new Promise<null>(resolve => setTimeout(() => resolve(null), DEFERRED_TAKEOVER_WAIT_MS))])
  if (generation !== accountGeneration.value) return
  if (database && (await ownsLocalBookmark(database, generation))) {
    // positionReady follows once SnapshotLocalDetail has switched the page.
    lateLocalDatabase.value = database
    return
  }
  if (generation !== accountGeneration.value) return
  positionReady.value = true
  void takeOverWhenReady(generation)
}
const databaseOwner = useState<string | null>('powersync-owner', () => null)
async function ownsLocalBookmark(database: PowerSyncDatabase, generation: number): Promise<boolean> {
  const lookup = useLocalBookmarks(database)
  return canTakeOverSnapshotLocally(() => ({
    isOwner: isOwner.value,
    startedGeneration: generation,
    currentGeneration: accountGeneration.value,
    tokenOwner: getTokenUserId(getUserToken()),
    databaseOwner: databaseOwner.value,
    existsLocally: () => lookup.exists(uuid)
  }))
}
// Startup finished after the bounded wait, or the bookmark had not synced yet: switch the readable REST page in
// place once the owner checks pass, re-checking whenever synchronization changes the bookmark table.
async function takeOverWhenReady(generation: number) {
  const database = await nuxtApp.$powersyncWhenReady()
  if (!database || generation !== accountGeneration.value) return
  if (lateLocalDatabase.value) return
  if (await ownsLocalBookmark(database, generation)) {
    if (!lateLocalDatabase.value) lateLocalDatabase.value = database
    return
  }
  if (lateLocalDatabase.value || generation !== accountGeneration.value || !isOwner.value) return
  // A repeated decision (for example after a PDF retry) replaces the previous subscription.
  stopWaitingForLocalRow?.()
  let checking = false
  const stop: () => void = database.onChange(
    {
      onChange: async (): Promise<void> => {
        if (checking) return
        checking = true
        try {
          if (lateLocalDatabase.value || generation !== accountGeneration.value) {
            stop()
            return
          }
          if (await ownsLocalBookmark(database, generation)) {
            stop()
            lateLocalDatabase.value = database
          }
        } finally {
          checking = false
        }
      }
    },
    { tables: ['sr_user_bookmark'], throttleMs: 300 }
  )
  stopWaitingForLocalRow = stop
}

// SnapshotLocalDetail mounted its queries against the late database.
function onLocalSourcesReady(sources: SnapshotLocalSources) {
  if (lateLocalDatabase.value !== sources.database) return
  // Switch only once the row is loaded; until then local archive/star state would read as defaults.
  const stop = watch(
    () => sources.row.row.value,
    row => {
      if (!row || lateLocalDatabase.value !== sources.database) return
      queueMicrotask(() => stop())
      lateLocalSources.value = sources
      localFirst.value = true
      localReady.value = true
      positionReady.value = true
      readingPosition?.retry()
    },
    { immediate: true }
  )
}
async function retryPdfContent() {
  await refreshContent()
  if (!error.value) await initializeClientDetail()
}

// visitor：AI 看 outline，评论看 marks
const hasOutline = computed(() => !!detail.value?.outline?.trim())
// Pro = 订阅未过期；owner+Pro 无条件展开 AI（outline 交由面板接口补齐）
const isPro = computed(() => !isSubscriptionExpired.value)
// 排除已删除的标记
const hasMarks = computed(() => marks.value?.mark_list?.some(m => !m.is_deleted) ?? false)

const isYoutube = computed(() => /<youtube-player\b/i.test(detail.value?.content ?? ''))
// Podcast body: the audio player, later with the cleaned transcript (slax-pod-article)
const isPodcast = computed(() => /<slax-media\b[^>]*data-kind="audio"/i.test(detail.value?.content ?? ''))
const translationCandidate = computed(() => {
  const bodyVersion = pageData.value?.bodyVersion
  const metadata = pageData.value?.metadata
  if (!bodyVersion || !bookmarkUid.value || !detail.value?.content || !isOwner.value ||
      metadata?.type !== 'article' || metadata.status !== BookmarkParseStatus.SUCCESS || metadata.trashed_at ||
      isYoutube.value || isPodcast.value || bodyHasYoutubeArticle(detail.value.content) || /class="slax-pod-article"/.test(detail.value.content)) return null
  return { bookmark_uid: bookmarkUid.value, body_version: bodyVersion }
})
const translationInput = computed(() => isPro.value ? translationCandidate.value : null)
const {
  status: translationStatus, completion: translationCompletion, units: translationUnits,
  paragraphs: translationParagraphs, language: translationLanguage, mode: translationMode,
  ready: translationPrepared, selectLanguage, setVisible: setTranslationVisible, retry: retryTranslation
} = useBookmarkTranslation(translationInput)
watch(translationCompletion, result => {
  if (result?.status === 'unavailable' && result.reason === 'unsupported_prose') {
    Toast.showToast({ text: t('snapshot_translation.no_eligible_paragraphs') })
  }
})
type TranslationAnchor = ReturnType<InstanceType<typeof BookmarkArticleLocalFirst>['translationAnchor']>
const translationResume = shallowRef<{ anchor: TranslationAnchor }>()
watch(() => translationInput.value?.body_version, () => { translationResume.value = undefined })

const showTranslation = async (mode: BookmarkTranslationMode, anchor = bookmarkArticle.value?.translationAnchor() ?? null) => {
  if (mode === translationMode.value) return
  cancelReaderRestore()
  translationResume.value = undefined
  translationMode.value = mode
  await nextTick()
  bookmarkArticle.value?.restoreTranslationAnchor(anchor)
}

async function requestTranslation(language: BookmarkTranslationLanguage) {
  if (!translationInput.value || (translationMode.value === 'bilingual' && language === translationLanguage.value)) return
  if (translationMode.value === 'original') {
    selectLanguage(language)
    // Build the bilingual source ranges while Original still has measurable layout.
    await nextTick()
    if (translationLanguage.value === language) return showTranslation('bilingual')
    return
  }
  const anchor = bookmarkArticle.value?.translationAnchor() ?? null
  cancelReaderRestore()
  selectLanguage(language)
  await nextTick()
  bookmarkArticle.value?.restoreTranslationAnchor(anchor)
}

const resumeTranslation = () => {
  const saved = translationResume.value
  if (saved) return showTranslation('bilingual', saved.anchor)
}

const revealOriginalForReference = () => {
  if (translationMode.value === 'original') return
  translationResume.value = { anchor: bookmarkArticle.value?.translationAnchor() ?? null }
  translationMode.value = 'original'
  return nextTick()
}

const podcastBodyHasArticle = computed(() => /class="slax-pod-article"/.test(detail.value?.content ?? ''))
const podcastMode = ref<'original' | 'translation'>('original')
const podcastTranslation = ref<PodcastTranslationContent | null>(null)
const podcastShowsTranslation = computed(() => isPodcast.value && podcastMode.value === 'translation' && !!podcastTranslation.value)
// The cleaned transcript replaced the player-only body: load it and mount the article again, so the
// processors run and marks are drawn on the new body
const bodyKey = ref(0)
const refreshBody = async () => {
  await refreshNuxtData(`content-${uuid}`)
  // Remount only for a new body; the status bar (inside the article) asks again a little later
  if (isPodcast.value ? podcastBodyHasArticle.value : youtubeBodyHasArticle.value) bodyKey.value++
}
// YouTube AI article: the cleaned article becomes the body (status bar above it while it is made).
// A bookmark that keeps the raw transcript body (marks on it) shows the article below the body as before
const youtubeBodyHasArticle = computed(() => bodyHasYoutubeArticle(detail.value?.content ?? ''))
const youtubeArticleBelow = ref(false)
const youtubeArticleView = computed(() =>
  pickYoutubeArticleView({ isYoutube: isYoutube.value && !!bookmarkUid.value, below: youtubeArticleBelow.value })
)
// Media cues for the transcript panel: the YouTube player's, or the podcast player's once the transcript exists
const youtubeCues = computed<{ t: number; text: string }[]>(() => {
  const content = detail.value?.content
  if (!content || typeof DOMParser === 'undefined') return []
  const el = new DOMParser().parseFromString(content, 'text/html').querySelector('youtube-player, slax-media[data-kind="audio"]')
  const raw = el?.getAttribute('data-cues')
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
})

// YouTube AI article shown below the body: once it is ready the original transcript in the body is folded (hidden,
// never removed, so marks and comments keep their place); the reader can show it again.
// A transcript with highlights starts unfolded: a folded highlight cannot be reached from its comment card.
const youtubeArticleReady = ref(false)
const youtubeTranscriptPref = ref<boolean | null>(null)
const youtubeTranscriptShown = computed(() => youtubeTranscriptPref.value ?? hasMarks.value)

// The podcast body already is the transcript; the raw cues panel only exists once they do
// A regex, not the parsed cues: the server has no DOMParser and must render the same panel list
const hasTranscriptPanel = computed(() => isYoutube.value || (isPodcast.value && /<slax-media\b[^>]*data-cues=/i.test(detail.value?.content ?? '')))

const sidePanels = computed<SnapshotPanelId[]>(() => {
  if (isOwner.value) return hasTranscriptPanel.value ? ['ai', 'transcript', 'chat', 'comment'] : ['ai', 'chat', 'comment']
  const panels: SnapshotPanelId[] = []
  if (hasOutline.value) panels.push('ai')
  if (hasTranscriptPanel.value) panels.push('transcript')
  if (hasMarks.value) panels.push('comment')
  return panels
})

// isH5 单一来源（≤768）
const { panelOpen, panelWidth, isH5, isOverlay } = useSnapshotLayout()
// 本地偏好：收起过就不再自动展开，手动打开就恢复；没记录时看窗口够不够宽
const { shouldAutoOpen, markOpened, markClosed } = useSidePanelPreference()

// 有划线→评论
// 否则 owner+Pro 直开 AI；visitor/非 Pro 仅有 outline 才展开；Transcript/Chat 不自动开
const autoDecided = ref(false)
let panelReady = false
const decideInitialPanel = () => {
  if (!panelReady || autoDecided.value || activePanel.value !== null || !tasksReady.value || isH5.value) return // 待初始任务完成
  if (!forceDecide.value && localFirst.value && localMarksQuery.value?.isLoading.value) return // 划线未就绪则等
  autoDecided.value = true
  // 用户收起过，或窗口放不下正文 + 面板，就不自动展开
  if (!shouldAutoOpen(window.innerWidth, panelWidth.value, isOverlay.value)) return
  const panel = pickInitialPanel({ hasMarks: hasMarks.value, isOwner: isOwner.value, isPro: isPro.value, hasOutline: hasOutline.value })
  if (panel) activePanel.value = panel
}
// 划线加载完补判
watch(
  () => localMarksQuery.value?.isLoading.value,
  () => decideInitialPanel()
)

watch([activePanel, subscriptionStatus], ([val, status], [previous]) => {
  const oldVal = previous !== val ? previous : null
  const paid = val === 'chat' || (val === 'ai' && !hasOutline.value)
  if (paid && (status === 'pending' || status === 'error')) {
    if (!loginVerify()) { activePanel.value = oldVal ?? null; return }
    panelOpen.value = true
    return
  }
  // AI/Chat 过登录+订阅校验
  // 有 outline 或 owner+Pro 则免校验直开
  if (val === 'ai' && !hasOutline.value && !(isOwner.value && isPro.value) && !showAnalyzed()) {
    activePanel.value = oldVal ?? null
    return
  }
  if (val === 'chat' && !showChatbot()) {
    activePanel.value = oldVal ?? null
    return
  }
  panelOpen.value = val !== null
  if (val !== null) lastOpenedPanel.value = val
})

// 切换侧栏，对齐扩展端
const isMac = isClient && /Mac/i.test(navigator.platform || navigator.userAgent)
// 挂载后再按平台改写，避免 hydration 不一致
const sidePanelShortcut = ref('Ctrl + Shift + Z')
onMounted(() => {
  if (isMac) sidePanelShortcut.value = '⌃ + ⇧ + Z'
})
// 用户主动开关面板走这里，记到本地偏好；程序性的开关（登录校验回退、小屏收起）不记
const onUserPanelChange = (id: SnapshotPanelId | null) => {
  autoDecided.value = true
  activePanel.value = id
  if (isH5.value) return
  if (id === null) markClosed()
  else markOpened()
}
const toggleSidePanel = () => {
  if (!sidePanels.value.length) return
  if (activePanel.value !== null) {
    onUserPanelChange(null)
    return
  }
  const restore = lastOpenedPanel.value && sidePanels.value.includes(lastOpenedPanel.value) ? lastOpenedPanel.value : sidePanels.value[0]
  onUserPanelChange(restore ?? null)
}
onKeyStroke(['z', 'Z'], e => {
  if (!isSidePanelShortcut(e, isMac) || !sidePanels.value.length) return
  e.preventDefault()
  const closing = activePanel.value !== null
  toggleSidePanel()
  if (closing) releaseSidePanelFocus()
})

// 小屏点击面板：切换 activePanel
const onBottomPanel = (id: SnapshotPanelId) => {
  autoDecided.value = true
  activePanel.value = activePanel.value === id ? null : id
}

// Restore server-rendered ARIA attributes before Vue hydrates the controls.
let pendingStartupPanel: SnapshotPanelId | null = null
onBeforeMount(() => {
  pendingStartupPanel = window.__slaxReaderStartup!.takePanel(readerPath)
})

// panelOpen 为共享 ref，需手动复位
onMounted(() => {
  panelOpen.value = false
  if (pendingStartupPanel && sidePanels.value.includes(pendingStartupPanel)) onUserPanelChange(pendingStartupPanel)
  panelReady = true
  decideInitialPanel()
  if (isOwner.value) shareInfo.ensure()

  // 埋点：bookmark_opened
  if (isClient) {
    const openedFrom = consumeEventEntry(['bookmarks', 'inbox_collection', 'search_result', 'discovery', 'continue_reading', 'direct'] as const, 'direct')
    eventLog({
      event_name: 'bookmark_opened',
      properties: {
        bookmark_id: detail.value?.bookmark_uuid || uuid,
        url_domain: (() => {
          try {
            return new URL(detail.value?.target_url || '').hostname
          } catch {
            return detail.value?.host_url || ''
          }
        })(),
        source: 'web_button',
        content_type: detail.value?.type === 'shortcut' ? 'url_only' : 'full_content',
        opened_from: openedFrom
      }
    })
  }
})

// 评论面板联动
const { activeInfoId, pendingSelection, pendingQuote, composeStroke, focusByInfoId, flashMarkByInfoId, openExistingComment, composerFocusTick, requestComposerFocus } = useCommentPanel({
  activePanel,
  articleSelection: bookmarkArticleSelection,
  allowAction: () => canActOnMarks.value
})

const replyToUid = ref<string | null>(null)

const onCommentCardClick = async (infoId: string) => {
  if (translationMode.value === 'bilingual') {
    cancelReaderRestore()
    if (isH5.value) activePanel.value = null
    await nextTick()
    if (bookmarkArticle.value?.revealTranslationMark(infoId)) return
  }
  if (translationMode.value !== 'original') await revealOriginalForReference()
  // 小屏：评论面板以 sheet 覆盖正文，点卡片要跳到正文划线，
  // 先收起评论列表再闪烁，否则高亮被面板挡住看不到
  if (isH5.value) {
    activePanel.value = null
    nextTick(() => flashMarkByInfoId(infoId))
    return
  }
  flashMarkByInfoId(infoId)
  requestComposerFocus()
}

const findCommentByUid = (comments: CommentNode[], markUid: string): CommentNode | null => {
  for (const comment of comments) {
    if (comment.markUid === markUid) return comment
    const child = findCommentByUid(comment.children ?? [], markUid)
    if (child) return child
  }
  return null
}

const onCommentReply = (comment: { markUid: string }) => {
  if (!canReplyToMarks.value || !comment.markUid) return
  const userStore = useUserStore()
  if (!userStore.isLogin) {
    showLoginModal({ redirect: location.href })
    return
  }

  const infos = bookmarkArticleSelection.value?.markItemInfos?.value ?? []
  for (const info of infos) {
    const found = findCommentByUid(info.comments, comment.markUid)
    if (found && !found.isDeleted) {
      activeInfoId.value = info.id
      replyToUid.value = comment.markUid
      pendingSelection.value = null
      pendingQuote.value = null
      composeStroke.value = false
      requestComposerFocus()
      break
    }
  }
}

const onReplyStroke = (infoId: string) => {
  if (!canActOnMarks.value) return
  activeInfoId.value = infoId
  replyToUid.value = null
  // 显式补评论意图，才弹输入框
  composeStroke.value = true
  requestComposerFocus()
}

// 取消划线，保留评论
const onCancelHighlight = async (infoId: string) => {
  if (!canActOnMarks.value) return
  const selection = bookmarkArticleSelection.value
  const info = selection?.markItemInfos?.value.find(i => i.id === infoId)
  if (!selection || !info) return
  try {
    await selection.deleteStroke(info)
    Toast.showToast({ text: t('common.tips.cancel_line_success'), type: ToastType.Success })
  } catch {
    Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
  }
}

// 删除本人纯评论
const onDeleteComment = async (infoId: string, comment: { markUid: string }) => {
  const selection = bookmarkArticleSelection.value
  if (!selection || !comment.markUid) return

  if (!isOwner.value) {
    const userId = useUserStore().userInfo?.userId
    const info = selection.markItemInfos?.value.find(item => item.id === infoId)
    const target = info ? findCommentByUid(info.comments, comment.markUid) : null
    const isRootComment = info?.comments.some(root => root.markUid === comment.markUid)
    const isOwnReply = !!userId && !isRootComment && target?.userId === userId && !target.isDeleted
    if (!isOwnReply) return
  }

  try {
    await selection.deleteComment(infoId, comment.markUid)
    Toast.showToast({ text: t('common.tips.delete_comment_success'), type: ToastType.Success })
  } catch {
    Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
  }
}

const onCommentSent = (infoId: string) => {
  focusByInfoId(infoId)
}

const onCancelReply = () => {
  pendingSelection.value = null
  pendingQuote.value = null
  activeInfoId.value = null
  replyToUid.value = null
  composeStroke.value = false
}

// 选区菜单点 chat：侧栏可能停在别的 tab，
// 先切到 chat 再塞引用
const onChatBotQuote = (quote: QuoteData) => {
  autoDecided.value = true
  if (activePanel.value !== 'chat') activePanel.value = 'chat'
  chatBotQuote(quote)
}

const findQuote = async (quote: QuoteData) => {
  if (translationMode.value !== 'original') await revealOriginalForReference()
  cancelReaderRestore()
  bookmarkArticle.value?.findQuote(quote)
}

const editTitleIcon: IconKey = 'snapshot.edit-title'
const feedbackIcon: IconKey = 'snapshot.feedback'

const menuLoading = ref(false)
const invalidTitle = ref(false)

// 标题与反馈均仅 owner 可见
const { appearance, setAppearance } = useReaderAppearance()
const appearanceDialog = ref<InstanceType<typeof ReaderAppearanceDialog>>()
const appearanceAvailable = computed(() => hasReaderProse(detail.value))

const moreMenuActions = computed<MoreMenuAction[]>(() => {
  const actions: MoreMenuAction[] = []
  if (isOwner.value) {
    actions.push({ id: 'edit_title', label: t('common.operate.edit_title'), icon: editTitleIcon })
    actions.push({ id: 'feedback', label: t('common.operate.report_issue'), icon: feedbackIcon })
  }
  if (appearanceAvailable.value) actions.push({ id: 'reader_appearance', label: t('reader_appearance.title') })
  return actions
})

const moreMenuClick = (action: MoreMenuAction, trigger: HTMLButtonElement | null) => {
  if (action.id === 'reader_appearance') appearanceDialog.value?.open(trigger)
  else if (action.id === 'feedback') showFeedback()
  else if (action.id === 'edit_title') editTitle()
}

// 修改标题：内联编辑
const editTitle = () => {
  const titleEl = document.querySelector('.bookmark-detail .article-title') as HTMLElement | null
  if (!titleEl) return

  if (titleEl.isContentEditable) {
    titleEl.focus()
    return
  }
  const fullTitle = titleEl.title
  invalidTitle.value = false

  titleEl.setAttribute('contenteditable', 'true')
  titleEl.focus()
  const range = document.createRange()
  range.selectNodeContents(titleEl)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)

  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Enter') {
      ev.preventDefault()
      titleEl.blur()
    }
    if (ev.key === 'Escape') {
      titleEl.textContent = fullTitle
      titleEl.blur()
    }
  }

  const finish = async () => {
    const newTitle = titleEl.textContent?.trim() || ''
    if (!newTitle) {
      invalidTitle.value = true
      return
    }
    invalidTitle.value = false
    titleEl.removeAttribute('contenteditable')
    titleEl.removeEventListener('blur', finish)
    titleEl.removeEventListener('keydown', onKey)
    if (newTitle !== fullTitle && bookmarkUid.value) {
      menuLoading.value = true
      try {
        if (localFirst.value && local.value) {
          await local.value.setAliasTitle(uuid, newTitle)
        } else {
          await request().post({ url: RESTMethodPath.BOOKMARK_ALIAS_TITLE, body: { bookmark_uid: bookmarkUid.value, alias_title: newTitle } })
          const meta = pageData.value?.metadata as SnapshotMetadata | undefined
          if (meta) {
            meta.title = newTitle
            meta.alias_title = newTitle
          }
        }
      } catch {
        titleEl.textContent = fullTitle
        Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
      } finally {
        menuLoading.value = false
      }
    } else {
      // 无改动或标题为空：恢复完整标题展示
      titleEl.textContent = fullTitle
    }
  }

  titleEl.addEventListener('blur', finish)
  titleEl.addEventListener('keydown', onKey)
}

// LF 用 localRow，REST 用 ref
// 都不进 detail，避免重渲染
const restArchived = ref<'inbox' | 'archive' | 'later'>('inbox')
const restStarred = ref<'star' | 'unstar'>('unstar')
watch(
  detail,
  d => {
    if (d) {
      restArchived.value = d.archived ?? 'inbox'
      restStarred.value = d.starred ?? 'unstar'
    }
  },
  { immediate: true }
)

const localArchived = computed<'inbox' | 'archive'>(() => (localRow.value?.row.value?.archive_status === 1 ? 'archive' : 'inbox'))
const localStarred = computed<'star' | 'unstar'>(() => (localRow.value?.row.value?.is_starred === 1 ? 'star' : 'unstar'))

const isArchived = computed(() => (localFirst.value ? localArchived.value !== 'inbox' : restArchived.value !== 'inbox'))
const isStarred = computed(() => (localFirst.value ? localStarred.value === 'star' : restStarred.value === 'star'))

const archiveIcon: IconKey = 'bookmark-action.archive'
const archiveIconOn: IconKey = 'bookmark-action.archive-active'
const starIcon: IconKey = 'bookmark-action.star'
const starIconOn: IconKey = 'bookmark-action.star-active'

const bottomToolbarActions = computed<BottomToolbarAction[]>(() => [
  // 归档后文案变「已归档」
  {
    id: 'archive',
    icon: isArchived.value ? archiveIconOn : archiveIcon,
    label: t(isArchived.value ? 'common.operate.archived' : 'common.operate.archive'),
    active: isArchived.value
  },
  // 加星后文案变「已加星」
  { id: 'star', icon: isStarred.value ? starIconOn : starIcon, label: t(isStarred.value ? 'common.operate.starred' : 'common.operate.star'), active: isStarred.value }
])

// 成功提示用光标 Toast，贴近按钮弹出
const showSuccessToast = (text: string, trackDom: HTMLElement | null) => {
  const baseContainer = trackDom?.closest('.bottom-toolbar') as HTMLElement | null
  if (trackDom && baseContainer) {
    CursorToast.showToast({ text, trackDom, baseContainer, type: ToastType.Success })
  } else {
    Toast.showToast({ text, type: ToastType.Success })
  }
}

const archiveBookmark = async (trackDom: HTMLElement | null) => {
  const status = isArchived.value ? 'inbox' : 'archive'
  try {
    if (localFirst.value && local.value) {
      await local.value.setArchive(uuid, status === 'archive')
    } else {
      await request().post({ url: RESTMethodPath.BOOKMARK_ARCHIVE, body: { bookmark_uid: bookmarkUid.value, status } })
      restArchived.value = status
    }
    showSuccessToast(t(status === 'archive' ? 'common.tips.archive_success' : 'common.tips.unarchive_success'), trackDom)
  } catch {
    Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
  }
}

const starBookmark = async (trackDom: HTMLElement | null) => {
  const status = isStarred.value ? 'unstar' : 'star'
  const isFirstStar = status === 'star' && isLocallyFirstStar(isStarred.value, shareInfo.info.value?.starred_count)
  try {
    if (localFirst.value && local.value) {
      await local.value.setStar(uuid, status === 'star')
    } else {
      await request().post({ url: RESTMethodPath.BOOKMARK_STAR, body: { bookmark_uid: bookmarkUid.value, status } })
      restStarred.value = status
    }

    if (status === 'star') {
      const result = await showFirstStarCue({
        isFirstStar,
        anchor: trackDom,
        baseContainer: trackDom?.closest('.bottom-toolbar') as HTMLElement | null
      })
      if (result === 'not-applicable') showSuccessToast(t('common.tips.star_success'), trackDom)
    } else {
      showSuccessToast(t('common.tips.unstar_success'), trackDom)
    }
  } catch {
    Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
  }
}

const bottomToolbarAction = (action: BottomToolbarAction, event: MouseEvent) => {
  // 同步取按钮 DOM，await 后会失效
  const trackDom = event.currentTarget as HTMLElement | null
  if (action.id === 'archive') archiveBookmark(trackDom)
  else if (action.id === 'star') starBookmark(trackDom)
}

const articleContext = useArticleContext(() => bookmarkArticle.value?.outlineProse())
const articleSource = computed(() => {
  const name = detail.value?.site_name?.trim()
  if (name) return name
  const host = detail.value?.host_url?.trim() || ''
  try {
    return host ? new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(host) ? host : `https://${host}`).hostname.replace(/^www\./i, '') : ''
  } catch {
    return host
  }
})

const twitterShareText = computed(() => {
  const m = detail.value
  if (!m) return ''
  const isPersonal = !!(m.user_info?.show_userinfo && m.user_info?.nick_name)
  if (isPersonal && ownerFirstComment.value) return ownerFirstComment.value
  return ''
})

const defineSeo = () => {
  const m = detail.value
  if (!m) return

  const title = `${m.title} - ${t('common.app.name')}`

  const isPersonal = !!(m.user_info?.show_userinfo && m.user_info?.nick_name)
  const ownerName = m.user_info?.nick_name || ''

  const bodyText = extractHTMLTextContent(m.content || '')
  const firstComment = ownerFirstComment.value
  const ogDescription = isPersonal && firstComment ? `${ownerName}：${firstComment.slice(0, 120)}` : (m.description || bodyText).slice(0, 120)

  const ogTitle = isPersonal && firstComment ? t('page.bookmarks_detail.og_title_with_notes', { title: m.title || '', author: ownerName }) : m.title

  const ogImage = m.content_cover || extractFirstContentImage(m.content || '', m.target_url) || ''

  useHead({
    titleTemplate: title,
    link: [{ rel: 'canonical', href: explicitLanguage(route.path) || m.pdf?.source === 'upload' ? selfUrl : m.target_url }, ...languageLinks(requestUrl.origin, route.path)]
  })

  useSeoMeta({
    title,
    description: ogDescription,
    ogType: 'article',
    ogTitle,
    ogDescription,
    ogUrl: selfUrl,
    ogSiteName: t('common.app.name'),
    ogLocale,
    ...(m.published_at ? { articlePublishedTime: m.published_at } : {}),
    ...(isPersonal ? { author: ownerName, articleAuthor: [ownerName] } : {}),
    twitterTitle: ogTitle,
    twitterDescription: ogDescription,
    twitterCard: 'summary_large_image',
    twitterSite: TWITTER_SITE,
    ...(ogImage ? { ogImage, twitterImage: ogImage, ogImageAlt: m.title || '', twitterImageAlt: m.title || '' } : {})
  })

  if (isServer && !ogImage) {
    defineOgImage('Share', { title: m.title || '' })
  }

  const datePublished = m.published_at || m.created_at
  useSchemaOrg([
    defineWebPage({
      name: title,
      description: ogDescription,
      ...(datePublished ? { datePublished } : {})
    }),
    defineArticle({
      '@id': '#article',
      headline: m.title || '',
      description: ogDescription,
      ...(ogImage ? { image: ogImage } : {}),
      ...(datePublished ? { datePublished } : {}),
      ...(m.target_url ? { isBasedOn: m.target_url } : {}),
      ...(isPersonal ? { author: { name: ownerName } } : {})
    })
  ])
}

const renderServerData = () => {
  try {
    defineSeo()
  } catch (error) {
    console.error(error)
  }
}

renderServerData()
</script>

<style lang="scss" scoped>
@media (max-width: 768px) {
  .bookmark-detail.is-pdf :deep(.comment-composer-send),
  .bookmark-detail.is-pdf :deep(.comment-meta-actions button),
  .bookmark-detail.is-pdf :deep(.comment-sub-actions button),
  .bookmark-detail.is-pdf :deep(.side-panel-tab),
  .bookmark-detail.is-pdf :deep(.side-panel-close) {
    min-height: 44px;
    min-width: 44px;
  }
}
.panel-load-error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  padding: 24px;
  min-width: 0;
  font-family: var(--slax-font-sans);

  &__message {
    margin: 0;
    color: var(--slax-text-muted);
    font-size: var(--slax-fs-aux);
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  &__action {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    min-width: 112px;
    max-width: 100%;
    padding: 8px 18px;
    border: 1px solid var(--slax-border-strong);
    border-radius: var(--slax-radius-sm);
    background: var(--slax-surface-solid);
    color: var(--slax-text);
    font-family: inherit;
    font-size: var(--slax-fs-aux);
    font-weight: 500;
    line-height: 1.5;
    text-align: center;
    cursor: pointer;

    &:hover {
      border-color: var(--slax-accent);
      background: var(--slax-surface);
    }

    &:active {
      background: var(--slax-accent-bg);
    }

    &:focus-visible {
      outline: 2px solid var(--slax-accent);
      outline-offset: 2px;
    }
  }
}

.pdf-ai-unavailable {
  padding: 24px;
  font-size: var(--slax-fs-aux);
  line-height: 1.6;
  color: var(--slax-text-muted);
}
.bookmark-detail {
  --slax-header-height: var(--slax-header-h-snapshot);

  // 勿设 flex，会挤偏正文
  --style: w-full relative;

  .topbar-article-title {
    max-width: 520px;
    font-family: var(--slax-font-serif);
    font-size: 15px;
    font-weight: 500;
    color: var(--slax-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: text;
    user-select: text;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity var(--slax-dur-normal),
      visibility var(--slax-dur-normal);

    &.shown {
      opacity: 1;
      visibility: visible;
    }

    @media (max-width: 768px) {
      display: none;
    }

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  .app-name {
    --style: 'flex items-center gap-10px text-brand font-serif font-500 line-height-28px cursor-pointer transition-opacity duration-fast hover:opacity-80';
    color: var(--slax-text);
    background: transparent;
    border: none;
    padding: 0;
    white-space: nowrap;

    @media (max-width: 380px) {
      min-width: 44px;
      min-height: 44px;
      justify-content: center;

      span {
        display: none;
      }
    }

    img {
      flex-shrink: 0;
      display: block;
    }
  }
}

.snapshot-fork-card { display: none; }

@media (max-width: 768px) {
  .bookmark-detail { --snapshot-fork-fade-reach: 96px; }

  [data-slax-theme='eink'] .bookmark-detail { --snapshot-fork-fade-reach: 0px; }

  .snapshot-fork-card:not(:empty) {
    display: block;
    position: fixed;
    inset: auto 0 0;
    pointer-events: none;
    z-index: 22;
  }

  .bookmark-detail.has-fork-card {
    :deep(.notes-pill-area),
    :deep(.notes-welcome) {
      z-index: 23;
    }

    :deep(.notes-pill-area) {
      background: none;
    }
  }

  .bookmark-detail :deep(.snapshot-content) {
    padding-bottom: calc(var(--snapshot-fork-reading-offset, 0px) + env(safe-area-inset-bottom));
  }
}

@media (max-width: 480px) {
  .bookmark-detail.has-save-action {
    :deep(.topbar-inner) {
      padding-inline: 12px;
    }

    :deep(.topbar-left),
    :deep(.topbar-right) {
      gap: 8px;
    }

    .app-name {
      min-width: 44px;
      min-height: 44px;
      justify-content: center;

      span {
        display: none;
      }
    }
  }
}

.comment-panel-wrap {
  --style: h-full flex flex-col overflow-hidden;
}

// The YouTube AI article is ready: fold the original transcript in the body. Hidden only, the DOM
// stays, so marks and comments on it keep working when it is shown again; the side panel is unchanged
.bookmark-detail.podcast-translated :deep(.slax-pod-article),
.bookmark-detail.podcast-translated :deep(.slax-pod-notes) {
  display: none;
}

.bookmark-detail.yt-transcript-folded :deep(.slax-yt-transcript) {
  display: none;
}

.error {
  --style: fixed inset-0 flex-center select-none text-(slate lg);
}
</style>

<!-- eslint-disable-next-line vue-scoped-css/enforce-style-type -->
<style lang="scss">
html {
  --style: bg-surface-solid;
}
/* 渐变走全局 token，同列表页 */
</style>
