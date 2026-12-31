<template>
  <div>
    <SnapshotDetailLayout class="bookmark-detail" :class="{ 'is-pdf': !!detail?.pdf }" @close-panel="onUserPanelChange(null)">
      <template #topbar>
        <SnapshotTopBar>
          <template #left>
            <button class="app-name" @click="navigateToBookmarks">
              <img src="@images/icon-logo-bookmark.png" width="22" height="22" alt="" />
              {{ $t('common.app.name') }}
            </button>
          </template>
          <template #theme-switcher>
            <ClientOnly><ThemeSwitcher /></ClientOnly>
          </template>
          <template #right>
            <SnapshotSharePopover />
            <SnapshotMoreMenu :actions="moreMenuActions" @action="moreMenuClick" />
          </template>
        </SnapshotTopBar>
      </template>

      <ReaderAppearanceDialog ref="appearanceDialog" :appearance="appearance" @change="setAppearance" />

      <template #tips>
        <ClientOnly>
          <TopTips
            v-show="detail"
            :is-show="true"
            :button-enabled="isShowTransferButton"
            :tipsText="shareText"
            :buttonText="isShowTransferButton === undefined ? '' : isShowTransferButton ? $t('page.share_detail.transfer_save') : $t('page.share_detail.transfered_save')"
            :buttonTextColor="isShowTransferButton ? '#5490C2' : 'txt-light'"
            :background-color="'#EDF8F2'"
            @clickButton="transferSaveClick"
          >
            <template #left>
              <img class="user-icon" v-if="!detail?.user_info?.avatar" src="@images/user-default-avatar.png" alt="" />
              <img class="user-icon" v-else :src="detail.user_info.avatar" alt="" />
            </template>
          </TopTips>
        </ClientOnly>
      </template>

      <BookmarkArticle
        v-if="detail"
        :key="detail.pdf?.document_id ?? 'title'"
        ref="bookmarkArticle"
        :detail="detail"
        :appearance="appearanceAvailable ? appearance : undefined"
        :marks="marks"
        :pdf-load-error="pdfLoadError"
        @retry-pdf="loadBookmarkDetail"
        @screen-lock-update="screenLockUpdate"
        @chat-bot-quote="onChatBotQuote"
      />
      <ClientOnly>
        <div class="login">
          <GoogleLoginButton ref="googleLoginBtn" v-if="!user" :redirect="redirectHref" />
        </div>
      </ClientOnly>

      <template #right-edge-toolbar>
        <SnapshotRightEdgeToolbar v-if="detail" :model-value="activePanel" @update:model-value="onUserPanelChange" :panel-open="activePanel !== null" />
      </template>

      <template #bottom-toolbar>
        <SnapshotBottomToolbar
          v-if="detail"
          v-show="!(isH5 && activePanel)"
          :actions="bottomToolbarActions"
          :active-panel="activePanel"
          @action="bottomToolbarAction"
          @panel="onBottomPanel"
        />
      </template>

      <template #side-panel>
        <SnapshotSidePanel :keyboard-aware="!!detail?.pdf" v-if="detail" :active-tab="activePanel" @update:active-tab="onUserPanelChange($event)">
          <template #ai>
            <ClientOnly>
              <p v-if="detail.pdf && detail.pdf.text_status !== 'ready'" class="pdf-ai-unavailable" role="status">{{ $t(`pdf.text_${detail.pdf.text_status}`) }}</p>
              <SnapshotSubscriptionStatus v-else-if="subscriptionStatus !== 'active'" :status="subscriptionStatus" @retry="refreshSubscription" />
              <SnapshotAIPanel v-else :pdf="!!detail.pdf" @find-quote="findQuote" :share-code="shareCode" :is-appeared="activePanel === 'ai'" @dismiss="activePanel = null" />
            </ClientOnly>
          </template>
          <template #chat>
            <p v-if="detail.pdf && detail.pdf.text_status !== 'ready'" class="pdf-ai-unavailable" role="status">{{ $t(`pdf.text_${detail.pdf.text_status}`) }}</p>
            <SnapshotSubscriptionStatus v-if="subscriptionStatus !== 'active'" :status="subscriptionStatus" @retry="refreshSubscription" />
            <SnapshotChatPanel
              v-if="!isSubscriptionExpired && (!detail.pdf || detail.pdf.text_status === 'ready')"
              ref="chatbot"
              :share-code="shareCode"
              :is-appeared="activePanel === 'chat'"
              :text-size="appearanceAvailable ? appearance.size : 'standard'"
              @dismiss="activePanel = null"
              @find-quote="findQuote"
            />
          </template>
          <template #comment>
            <ClientOnly>
              <div class="comment-panel-wrap">
                <SnapshotCommentList
                  :infos="commentInfos"
                  :active-info-id="activeInfoId"
                  :allow-action="!!detail?.share_info?.allow_action"
                  :user-list="marks?.user_list"
                  @card-click="onCommentCardClick"
                  @reply="onCommentReply"
                  @reply-stroke="onReplyStroke"
                />
                <SnapshotCommentComposer
                  :allow-action="!!detail?.share_info?.allow_action"
                  :article-selection="bookmarkArticleSelection"
                  :pending-selection="pendingSelection"
                  :pending-quote="pendingQuote"
                  :active-info-id="activeInfoId"
                  :infos="commentInfos"
                  :reply-to-uid="replyToUid"
                  :compose-stroke="composeStroke"
                  @sent="onCommentSent"
                  @cancel-reply="onCancelReply"
                />
              </div>
            </ClientOnly>
          </template>
        </SnapshotSidePanel>
      </template>
    </SnapshotDetailLayout>

    <ClientOnly>
      <div class="status" v-if="loading">
        <div class="loading" v-if="loading">
          <div class="i-svg-spinners:90-ring w-1em"></div>
          <span class="ml-5">{{ $t('page.bookmarks_detail.loading') }}</span>
        </div>
      </div>
    </ClientOnly>
  </div>
</template>

<script lang="ts" setup>
import BookmarkArticle from '~/components/Article/BookmarkArticle.vue'
import ReaderAppearanceDialog from '~/components/Article/ReaderAppearanceDialog.vue'
import ThemeSwitcher from '~/components/global/ThemeSwitcher.vue'
import GoogleLoginButton from '~/components/GoogleLoginButton.vue'
import SnapshotDetailLayout from '~/components/Layouts/SnapshotDetailLayout.vue'
import SnapshotSidePanel from '~/components/Layouts/SnapshotSidePanel.vue'
import SnapshotAIPanel from '~/components/Snapshot/SnapshotAIPanel.vue'
import SnapshotBottomToolbar, { type BottomToolbarAction } from '~/components/Snapshot/SnapshotBottomToolbar.vue'
import SnapshotChatPanel from '~/components/Snapshot/SnapshotChatPanel.vue'
import SnapshotCommentComposer from '~/components/Snapshot/SnapshotCommentComposer.vue'
import SnapshotCommentList from '~/components/Snapshot/SnapshotCommentList.vue'
import SnapshotMoreMenu, { type MoreMenuAction } from '~/components/Snapshot/SnapshotMoreMenu.vue'
import SnapshotRightEdgeToolbar from '~/components/Snapshot/SnapshotRightEdgeToolbar.vue'
import SnapshotSharePopover from '~/components/Snapshot/SnapshotSharePopover.vue'
import SnapshotSubscriptionStatus from '~/components/Snapshot/SnapshotSubscriptionStatus.vue'
import SnapshotTopBar from '~/components/Snapshot/SnapshotTopBar.vue'
import TopTips from '~/components/Tips/TopTips.vue'

import { pdfTitlePreview } from '~/utils/pdfPreview'

import type { MarkDetail, ShareBookmarkDetail } from '@commons/frontend-types/models'
import { formatDate } from '@commons/frontend-utils/date'
import { isClient, isServer } from '@commons/frontend-utils/is'
import { extractHTMLTextContent } from '@commons/frontend-utils/text'
import { RESTMethodPath } from '@slax-reader/contracts/const'
import type { BookmarkExistsResp } from '@slax-reader/contracts/interface'
import type { QuoteData } from '~/components/Chat/type'
import type { SnapshotPanelId } from '~/components/Snapshot/panels'
import Toast, { ToastType } from '~/components/Toast'
import { useBookmark } from '~/composables/bookmark/useBookmark'
import { useCommentPanel } from '~/composables/useCommentPanel'
import { articleHasKatex, loadKatexStyles } from '~/composables/useKatexStyles'
import { hasReaderProse, useReaderAppearance } from '~/composables/useReaderAppearance'
import { useSnapshotLayout } from '~/composables/useSnapshotLayout'

const { t } = useI18n()
const router = useRoute()
const loading = ref(false)

const config = useRuntimeConfig().public
const detailRequest = request()

const googleLoginBtn = ref<InstanceType<typeof GoogleLoginButton>>()
const shareCode = String(router.params.id)
const detail = ref<ShareBookmarkDetail>()
const marks = ref<MarkDetail>()
const pdfLoadError = ref(false)
const clientReady = import.meta.client ? new Promise<void>(resolve => onNuxtReady(resolve)) : undefined

const bookmarkArticle = ref<InstanceType<typeof BookmarkArticle>>()
const chatbot = ref<InstanceType<typeof SnapshotChatPanel>>()

// 从 BookmarkArticle 暴露的 articleSelection 实例（Phase 5 评论面板）
const bookmarkArticleSelection = computed(() => bookmarkArticle.value?.articleSelection ?? null)

const commentInfos = computed(() => bookmarkArticleSelection.value?.markItemInfos?.value ?? [])

const isShowTransferButton = ref<boolean>()

const shareText = computed(() => {
  return t('page.share_detail.share_text', {
    user: detail.value?.user_info?.nick_name,
    date: formatDate(new Date(detail.value?.share_info?.created_at || ''), 'YYYY-MM-DD')
  })
})

const { appearance, setAppearance } = useReaderAppearance()
const appearanceDialog = ref<InstanceType<typeof ReaderAppearanceDialog>>()
const appearanceAvailable = computed(() => hasReaderProse(detail.value))

const moreMenuActions = computed<MoreMenuAction[]>(() => {
  const actions: MoreMenuAction[] = [{ id: 'feedback', label: t('common.operate.feedback') }]
  if (appearanceAvailable.value) actions.push({ id: 'reader_appearance', label: t('reader_appearance.title') })
  return actions
})

// Phase 3：activePanel + BottomToolbar（s 页仅 top 按钮）
const activePanel = ref<SnapshotPanelId | null>(null)
let panelChosen = false
const onUserPanelChange = (id: SnapshotPanelId | null) => {
  panelChosen = true
  activePanel.value = id
}
const account = useAccountContext()
watch(() => account.context.value.accountKey, () => { activePanel.value = null }, { flush: 'sync' })

// 同步 panelOpen 到 useSnapshotLayout，驱动三档布局挤压
const { panelOpen, isH5 } = useSnapshotLayout()
onMounted(() => { panelOpen.value = activePanel.value !== null })

// 小屏底部栏点击面板：切换 activePanel（经下面的 watch 走登录/订阅校验）
const onBottomPanel = (id: SnapshotPanelId) => {
  onUserPanelChange(activePanel.value === id ? null : id)
}

// Phase 5：评论面板联动（必须在 activePanel 声明之后）
const { activeInfoId, pendingSelection, pendingQuote, composeStroke, focusByInfoId, flashMarkByInfoId } = useCommentPanel({
  activePanel,
  articleSelection: bookmarkArticleSelection
})

const replyToUid = ref<string | null>(null)

const onCommentCardClick = (infoId: string) => {
  flashMarkByInfoId(infoId)
}

const onCommentReply = (comment: { markUid: string }) => {
  const infos = bookmarkArticleSelection.value?.markItemInfos?.value ?? []
  for (const info of infos) {
    const found = info.comments.some(c => c.markUid === comment.markUid || c.children?.some(ch => ch.markUid === comment.markUid))
    if (found) {
      activeInfoId.value = info.id
      replyToUid.value = comment.markUid
      break
    }
  }
}

const onReplyStroke = (infoId: string) => {
  activeInfoId.value = infoId
  replyToUid.value = null
  // 显式补评论意图，才弹输入框
  composeStroke.value = true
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

const bottomToolbarActions = computed<BottomToolbarAction[]>(() => [{ id: 'top', icon: 'snapshot.back-to-top', label: t('common.operate.top') }])

const bottomToolbarAction = (action: BottomToolbarAction) => {
  if (action.id === 'top') backToTop()
}

const defineSeo = () => {
  if (!detail.value) {
    return
  }

  if (detail.value.type === 'pdf') {
    const title = `${detail.value.title} - ${t('common.app.name')}`
    useHead({ title })
    useSeoMeta({ title, ogTitle: title, twitterTitle: title })
    return
  }

  const wordText = extractHTMLTextContent(detail.value?.content || '')
  const title = `${detail.value?.title} - ${t('common.app.name')}`
  const description = wordText.length < 60 ? wordText : wordText.slice(0, 60)
  const sourceUrl = detail.value?.target_url ?? `${config.SHARE_BASE_URL}/s/${shareCode}`

  useHead({
    titleTemplate: `${detail.value?.title} - ${t('common.app.name')}`,
    link: [
      {
        rel: 'canonical',
        href: sourceUrl
      }
    ]
  })

  useSeoMeta({
    title,
    description,
    ogType: 'article',
    ogDescription: description,
    applicationName: t('common.app.name'),
    author: detail.value?.user_info.nick_name,
    twitterTitle: title,
    twitterDescription: description
  })

  useSchemaOrg([
    defineWebPage({
      name: title,
      description: description,
      datePublished: detail.value?.share_info.created_at
    }),

    defineArticle({
      '@id': '#article',
      headline: title,
      description: description,
      image: detail.value?.user_info.avatar,
      datePublished: detail.value?.share_info.created_at,
      isBasedOn: sourceUrl
    })
  ])
}

const loadMarks = async () => {
  try {
    const res = await request().get<MarkDetail>({
      url: RESTMethodPath.SHARE_BOOKMARK_MARK_LIST,
      query: {
        share_code: shareCode
      }
    })

    marks.value = res
  } catch (error) {
    marks.value = {
      mark_list: [],
      user_list: {}
    }
  }
}

const loadBookmarkDetail = async () => {
  pdfLoadError.value = false
  try {
    if (!detail.value || (detail.value.type === 'pdf' && !detail.value.pdf)) {
      const data = await detailRequest.get<ShareBookmarkDetail>({
        url: RESTMethodPath.SHARE_BOOKMARK_DETAIL,
        query: { share_code: shareCode }
      })

      if (data) {
        if (data.type !== 'pdf' && data.content && articleHasKatex(data.content)) await loadKatexStyles()
        detail.value = data
      }
    }

    await loadMarks()
  } catch {
    pdfLoadError.value = detail.value?.type === 'pdf'
  }
}

const fetchServerData = async () => {
  const { data } = await useAsyncData(`share-detail-${shareCode}`, async () => {
    const response = await request().get<ShareBookmarkDetail>({
      url: RESTMethodPath.SHARE_BOOKMARK_DETAIL,
      query: {
        share_code: shareCode
      }
    })
    if (import.meta.client && response?.content && response.type !== 'pdf' && articleHasKatex(response.content)) {
      await loadKatexStyles()
    }
    if (import.meta.server && response) {
      const title = pdfTitlePreview(response)
      if (title) return title as ShareBookmarkDetail
    }
    return response
  })

  data.value && (detail.value = data.value)
}

const renderServerData = async () => {
  try {
    isServer &&
      defineOgImage('Share', {
        title: `${detail.value?.title || ''}`
      })

    defineSeo()
  } catch (error) {
    console.error(error)
  }
}

await fetchServerData()
await renderServerData()

const {
  user,
  isSubscriptionExpired,
  subscriptionStatus,
  refreshSubscription,
  redirectHref,
  showAnalyzed,
  showChatbot,
  chatBotQuote,
  showFeedback,
  backToTop,
  loginVerify,
  screenLockUpdate,
  navigateToNotification,
  navigateToBookmarks
} = useBookmark({
  chatbot,
  quoteScope: () => account.context.value.generation,
  quoteActive: () => activePanel.value === 'chat',
  typeOptions: () => {
    return {
      type: BookmarkType.Share,
      title: detail.value?.title || '',
      shareCode
    }
  },
  initialRequestTask: async () => {
    if (!isClient) {
      return
    }

    if (detail.value?.type === 'pdf' && !detail.value.pdf) await clientReady
    await loadBookmarkDetail()
  },
  initialTasksCompleted: () => {
    if (!isClient) {
      return
    }

    nextTick(() => {
      // 桌面态默认打开 comment tab（snapshot.md §4.3）
      const isMobile = window.innerWidth <= 768
      if (!isMobile && !panelChosen) {
        activePanel.value = 'comment'
      }
    })
  }
})

const checkShowTransferButton = () => {
  request()
    .post<BookmarkExistsResp>({
      url: RESTMethodPath.BOOKMARK_EXISTS,
      body: {
        target_url: location.href
      }
    })
    .then(res => {
      isShowTransferButton.value = !res?.exists
    })
}

if (isClient) {
  watch(
    () => user.value,
    (value, oldValue) => {
      if (value && value.userId !== oldValue?.userId) {
        checkShowTransferButton()
      }
    },
    { immediate: true }
  )
}

watch([activePanel, subscriptionStatus], ([val, status], [previous]) => {
  const oldVal = previous !== val ? previous : null
  if ((val === 'ai' || val === 'chat') && (status === 'pending' || status === 'error')) {
    if (!loginVerify()) { activePanel.value = oldVal ?? null; return }
    panelOpen.value = true
    return
  }
  if ((val === 'ai' && !showAnalyzed()) || (val === 'chat' && !showChatbot())) {
    activePanel.value = oldVal ?? null
    return
  }
  panelOpen.value = val !== null
})

const findQuote = (quote: QuoteData) => {
  bookmarkArticle.value?.findQuote(quote)
}

// 划词点 Chat：先切侧栏再塞引用
const onChatBotQuote = (quote: QuoteData) => {
  panelChosen = true
  if (activePanel.value !== 'chat') {
    activePanel.value = 'chat'
  }
  chatBotQuote(quote)
}

const transferSaveClick = () => {
  if (!loginVerify()) {
    return
  }

  request()
    .post<{ bmId: number }>({
      url: RESTMethodPath.ADD_URL_BOOKMARK,
      body: {
        target_url: location.href
      }
    })
    .then(res => {
      isShowTransferButton.value = false
      Toast.showToast({
        text: t('common.tips.transfer_save_success'),
        type: ToastType.Success
      })
    })
}

const moreMenuClick = (action: MoreMenuAction, trigger: HTMLButtonElement | null) => {
  if (action.id === 'reader_appearance') appearanceDialog.value?.open(trigger)
  else if (action.id === 'feedback') {
    showFeedback()
  }
}
</script>

<style lang="scss" scoped>
@media (max-width: 768px) {
  .bookmark-detail.is-pdf :deep(.comment-composer-send),
  .bookmark-detail.is-pdf :deep(.comment-meta-actions button),
  .bookmark-detail.is-pdf :deep(.comment-sub-actions button),
  .bookmark-detail.is-pdf :deep(.side-panel-tab),
  .bookmark-detail.is-pdf :deep(.side-panel-close) { min-height: 44px; min-width: 44px; }
}
.pdf-ai-unavailable { padding: 24px; font-size: var(--slax-fs-aux); line-height: 1.6; color: var(--slax-text-muted); }
.bookmark-detail {
  // 公开快照页归在 snapshot 档（DESIGN.md §5.5：52px），
  // 通过 override --slax-header-height 让本页的 DetailLayout .header-container（h-header）拿到 52
  --slax-header-height: var(--slax-header-h-snapshot);

  --style: w-full min-h-screen relative flex justify-center items-start;

  .user-icon {
    --style: 'rounded-full border-(1px txt-btn solid) w-24px h-24px relative overflow-hidden cursor-pointer transition-transform duration-normal hover:scale-102 active:scale-105';
    img {
      --style: absolute w-full h-full top-0 left-0 object-contain;
    }
  }

  .app-name {
    --style: 'flex items-center gap-10px text-brand font-serif font-500 line-height-28px cursor-pointer transition-opacity duration-fast hover:opacity-80';
    color: var(--slax-text);
    background: transparent;
    border: none;
    padding: 0;

    img {
      flex-shrink: 0;
      display: block;
    }
  }

  .login {
    --style: flex-center mt-0 pb-170px;
  }
}

.comment-panel-wrap {
  --style: h-full flex flex-col overflow-hidden;
}

.status {
  --style: fixed inset-0 flex-center;

  .loading {
    --style: relative p-10 flex-1 flex-center max-w-3xl min-h-screen text-(slate lg) z-100;
  }
}
</style>

<!-- eslint-disable-next-line vue-scoped-css/enforce-style-type -->
<style lang="scss">
html {
  --style: bg-surface-solid;
}
/* 渐变走全局 token，同列表页 */
</style>
