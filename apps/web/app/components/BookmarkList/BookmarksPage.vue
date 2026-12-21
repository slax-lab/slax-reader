<template>
  <div class="bookmarks-view">
    <ReceiveSubscribeModal
      v-if="ordinaryModalOpen && isInboxPath(route.path) && !kocFlow.state.value.pending && !kocFlow.blocksOnboarding.value"
      :sub-title="t('component.subscribe.confirm_message', { month: t('component.plan_card.plans.1.one_month') })"
      :confirm-text="t('component.subscribe.confirm')"
      :cancel-text="t('component.subscribe.cancel')"
      activity_id="platform_0527"
      activity_type="platform_0527"
      :on-disposed-settlement="ordinaryDisposedSettlement"
      @outcome="ordinaryOutcome"
    />
    <div class="fixed left-0 top-0 z-100 h-0px w-full flex-center">
      <Transition name="list-loading">
        <div class="h-30px w-30px translate-y-50px rounded-full bg-surface-solid shadow-md flex-center -mt-30px" v-show="!rssActive && showRefreshLoading">
          <div class="i-svg-spinners:90-ring text-h2 text-accent"></div>
        </div>
      </Transition>
    </div>

    <AddUrlTopModal v-model:show="isShowTopModal" :initial-mode="addInitialMode" :opener="addOpener" :submit-feed="addFeed" @add-url-success="addUrlSuccess" />

    <!-- FAB：浮动添加按钮 -->
    <BookmarksFab v-show="!rssActive" @click="showAdd('url', $event)" />

    <BookmarksLayout
      ref="bookmarksLayout"
      :search-text="rssActive ? rssSearch : searchText"
      @search="text => (rssActive ? (rssSearch = text) : (searchText = text))"
      @feedback="feedbackClick"
    >
      <template v-slot:sidebar-left>
        <TabsSidebar ref="tabsSidebar" :tabType="rssActive ? 'rss' : searchText ? '' : filterStatus" @change-tab="inboxClick" />
        <!-- fork-only：领取订阅入口 -->
        <div v-if="showReceiveSubscribe && !kocFlow.state.value.pending && !kocFlow.blocksOnboarding.value" class="sidebar-promo" @click="receiveActivity">
          <img :loading="isDesktopSidebar ? 'eager' : 'lazy'" src="@internal/images/tips-receive-subscribe-cn.png" alt="" v-if="$i18n.locale === 'zh'" />
          <img :loading="isDesktopSidebar ? 'eager' : 'lazy'" src="@internal/images/tips-receive-subscribe-en.png" alt="" v-else />
        </div>
        <ClientOnly>
          <div v-if="heatmapPageActive && isDesktopSidebar && heatmapAccountKey && localAccountSynced" :key="heatmapAccountKey">
            <Transition name="heatmap-visibility" appear>
              <ReadingHeatmap v-if="!sidebarCollapsed && readingHeatmapVisible" @close="hideReadingHeatmap" />
            </Transition>
          </div>
        </ClientOnly>
      </template>
      <template v-slot:content-header>
        <div v-show="!rssActive">
          <!-- 首次同步进度：main 内第一个元素，位于 FeedSwitcher 上方 -->
          <LocalSyncProgress v-if="isFirstSyncing" :percent="syncPercent" :downloaded="syncDownloaded" :total="syncTotal" />

          <BookmarksContentHeader
            v-if="!rssActive && !activeCollection"
            :search-text="searchText"
            :filter-status="filterStatus"
            :filter-topic-ids="filterTopicIds"
            :filter-topic-name="filterTopicName"
            :filter-collection-id="filterCollectionId"
            :filter-collection-name="filterCollectionName"
            @back="() => (searchText = '')"
            @search-status-update="status => (isSearching = status)"
            @select-tag="selectTopics"
            @select-untagged="() => inboxClick('untagged')"
            @select-collect="selectCollection"
            @code-update="(code: string) => (filterCollectionCode = code)"
          />

          <!-- Continue reading: global to the Inbox, above the subscribed-collection avatars -->
          <ClientOnly>
            <ContinueReadingStrip v-if="showContinueReading" @hide="hideContinueReading" />
          </ClientOnly>

          <!-- 切换器：星标/回收站隐藏，强制文字；专栏 feed 也隐藏。归档和收件箱一样可切卡片 -->
          <ListLayoutSwitcher
            v-if="showFeedSwitcher || showListToolbar"
            :show-toolbar="showListToolbar"
            v-model="listMode"
            :last-updated-text="subscriptionReady && subscribedCollections.length === 0 ? lastUpdatedText : ''"
            :show-leading="!!sourceFilter"
          >
            <template v-if="showFeedSwitcher" #avatars>
              <ClientOnly>
                <FeedSwitcher
                  :active-code="activeCollectionCode"
                  :collections="subscribedCollections"
                  :animate-code="feedAnimateCode"
                  :fade-codes="feedFadeCodes"
                  @select="selectFeed"
                  @animated="onFeedAnimated"
                />
              </ClientOnly>
            </template>
            <template #leading>
              <div v-if="sourceFilter" class="source-filter-tag">
                <span class="source-filter-prefix">{{ $t('page.bookmarks_index.source_filter_site') }}:</span>
                <span class="source-filter-label">{{ sourceFilter.label }}</span>
                <button class="source-filter-close" type="button" :aria-label="$t('common.operate.cancel')" @click="clearSourceFilter">
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </div>
            </template>
          </ListLayoutSwitcher>

          <h2 v-if="activeCollection" class="feed-featured-title">
            <span class="feed-featured-meta">
              <span class="feed-featured-name">{{ activeCollection.name }}</span>
              <span class="feed-subscription-meta" :class="{ expired: feedExpired }">
                {{ feedStatusText }}
              </span>
            </span>
            <span class="feed-featured-actions">
              <a class="feed-home-btn" :href="collectionHomeUrl" target="_blank" rel="noopener" @click="keepInstalledPwaInPlace($event, collectionHomeUrl)">
                {{ $t('page.bookmarks_index.collection_feed.view_home') }}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 12h14" />
                  <path d="M13 6l6 6-6 6" />
                </svg>
              </a>
              <button v-if="feedExpired" class="feed-renew-btn" type="button" @click="openCollectionHome">
                {{ $t('page.bookmarks_index.collection_feed.renew') }}
              </button>
            </span>
          </h2>
        </div>
      </template>
      <template v-slot:content-list>
        <FeedPanel v-if="rssVisited" ref="rssPanel" v-show="rssActive" :active="rssActive" :search="rssSearch" v-model:list-mode="listMode" @add-feed="showAdd('feed', $event)" />
        <div v-show="!rssActive">
          <!-- fork-only：星标视图顶部合集引导横幅 -->
          <ClientOnly>
            <StarredSharePrompt v-if="filterStatus === 'starred' && !searchText && !activeCollectionCode && !loading" />
          </ClientOnly>

          <!-- 专栏已过期/已关闭：锁图标空状态 -->
          <div v-if="feedBlocked" class="feed-closed-view">
            <div class="feed-closed-icon" aria-hidden="true">
              <AppIcon name="empty.lock" :size="32" />
            </div>
            <h3 class="feed-closed-title">{{ feedClosedTitle }}</h3>
            <p class="feed-closed-desc">{{ feedClosedDesc }}</p>
          </div>

          <!-- 专栏 feed：富卡片（标题 + X条划线 + 第一条划线预览 + 作者头像），点击 → /b -->
          <CollectionFeedList v-else-if="activeCollection" :bookmarks="collectionBookmarks" :author-avatar="activeOwnerAvatar" :collection-code="activeCollection.code" />

          <!-- key 重建：切换列表不清空，
             复用会残留旧缓存致错位 -->
          <BookmarkListContent
            v-else-if="showList && !popupSubscriptionCode"
            :key="`${filterStatus}:${filterTopicIds.join(',')}:${filterCollectionId}:${activeCollectionCode}:${sourceFilter?.domain || ''}`"
            :filter-status="filterStatus"
            :grouped-bookmarks="groupedBookmarks"
            :data-source="bookmarkDataSource"
            :highlights="highlights"
            :list-mode="listMode"
            :space-before-text-list="showFeedSwitcher && !sourceFilter"
            :filter-collection-code="filterCollectionCode"
            @delete="handleDelete"
            @archive-update="handleCellArchive"
            @alias-title-update="handleCellAliasTitle"
            @bookmark-update="handleCellBookmarkUpdate"
            @select-tag="selectTagFromCell"
            @source-filter="applySourceFilter"
          />

          <template v-if="!popupSubscriptionCode && !feedBlocked && !(isTransitioning && isDataEmpty) && !searchText && !isFirstSyncing">
            <!-- 跳转期间按 B 展示 -->
            <BookmarksEmptyState
              v-if="!loading && isDataEmpty"
              :filter-status="filterStatus"
              :is-current-inbox-tab="isCurrentInboxTab"
              :is-first-load="isFirstLoad"
              :inbox-state="inboxState === 'A' ? 'B' : inboxState"
            />
            <ListBottomStatus
              v-else
              :loading="loading"
              :ending="ending"
              :is-refresh-loading="isRefreshLoading"
              :is-in-trash="isInTrash"
              :filter-status="filterStatus"
              :filter-topic-ids="filterTopicIds"
              :filter-collection-id="filterCollectionId"
            />
          </template>
        </div>
      </template>
    </BookmarksLayout>
  </div>
</template>

<script lang="ts" setup>
import AppIcon from '~/components/AppIcon.vue'
import AddUrlTopModal from '~/components/BookmarkList/AddUrlTopModal.vue'
import BookmarkListContent from '~/components/BookmarkList/BookmarkListContent.vue'
import BookmarksContentHeader from '~/components/BookmarkList/BookmarksContentHeader.vue'
import BookmarksEmptyState from '~/components/BookmarkList/BookmarksEmptyState.vue'
import BookmarksFab from '~/components/BookmarkList/BookmarksFab.vue'
import CollectionFeedList from '~/components/BookmarkList/CollectionFeedList.vue'
import ContinueReadingStrip from '~/components/BookmarkList/ContinueReadingStrip.vue'
import FeedSwitcher from '~/components/BookmarkList/FeedSwitcher.vue'
import ListBottomStatus from '~/components/BookmarkList/ListBottomStatus.vue'
import ListLayoutSwitcher from '~/components/BookmarkList/ListLayoutSwitcher.vue'
import LocalSyncProgress from '~/components/BookmarkList/LocalSyncProgress.vue'
import ReadingHeatmap from '~/components/BookmarkList/ReadingHeatmap.vue'
import StarredSharePrompt from '~/components/BookmarkList/StarredSharePrompt.vue'
import TabsSidebar from '~/components/BookmarkList/TabsSidebar.vue'
import FeedPanel from '~/components/FeedPanel.vue'
import ReceiveSubscribeModal from '~/components/GetSubscribeModal.vue'
import BookmarksLayout from '~/components/Layouts/BookmarksLayout.vue'

import { eventLog } from '~/utils/analytics'
import { isInboxPath } from '~/utils/promotionFlow'

import { useBookmarkData } from '@/composables/bookmark/useBookmarkData'
import { type CollectionBookmarkItem, type LocalCollectionItem, useLocalCollections } from '@/composables/bookmark/useLocalCollections'
import { useOwnerInfo } from '@/composables/bookmark/useOwnerInfo'
import { usePopupInboxCheckpoint } from '@/composables/bookmark/usePopupInboxCheckpoint'
import type { BookmarkTag } from '@commons/frontend-types/models'
import { RESTMethodPath } from '@slax-reader/contracts/const'
import type { UserInfo } from '@slax-reader/contracts/interface'
import { useMediaQuery } from '@vueuse/core'
import { showFeedbackModal } from '~/components/Modal'
import Toast from '~/components/Toast'
import { useBookmarkFilter } from '~/composables/bookmark/useBookmarkFilter'
import { useContinueReadingVisibility } from '~/composables/bookmark/useContinueReadingVisibility'
import { useInboxOnboardingState } from '~/composables/bookmark/useInboxOnboardingState'
import { useListLayoutMode } from '~/composables/bookmark/useListLayoutMode'
import { useReadingHeatmapVisibility } from '~/composables/bookmark/useReadingHeatmapVisibility'
import { useRefreshIndicator } from '~/composables/bookmark/useRefreshIndicator'
import { useSidebarCollapsed } from '~/composables/bookmark/useSidebarCollapsed'
import { useKocPromotionFlow } from '~/composables/promotion/useKocPromotionFlow'
import { useAccountContext } from '~/composables/useAccountContext'
import { useUserStore } from '~/stores/user'

const { t, locale } = useI18n()

defineOptions({
  name: 'bookmarks'
})

useHead({
  titleTemplate: t('common.app.name')
})

const bookmarksLayout = ref<InstanceType<typeof BookmarksLayout>>()
const isDesktopSidebar = useMediaQuery('(min-width: 921px)')
const tabsSidebar = ref<InstanceType<typeof TabsSidebar>>()
const route = useRoute()
const router = useRouter()
const rssActive = computed(() => route.query.view === 'rss')
const rssVisited = ref(rssActive.value)
const rssSearch = ref('')
watch(rssActive, active => {
  if (active) rssVisited.value = true
})
const userStore = useUserStore()

const searchText = ref('')
const isSearching = ref(false)
const isShowTopModal = ref(false)
const addInitialMode = ref<'url' | 'feed'>('url')
const rssPanel = ref<InstanceType<typeof FeedPanel>>()
const addOpener = shallowRef<HTMLElement>()
const showAdd = (mode: 'url' | 'feed', event: MouseEvent) => {
  addOpener.value = event.currentTarget as HTMLElement
  addInitialMode.value = mode
  isShowTopModal.value = true
}
const addFeed = async (url: string, name: string) => {
  rssVisited.value = true
  await nextTick()
  if (!rssPanel.value) throw new Error('source_unavailable')
  await rssPanel.value.addFeed(url, name)
  rssSearch.value = ''
  await inboxClick('rss')
}

// fork-only：本地 userInfo ref
const userInfo = ref<UserInfo>()

// fork-only：领取订阅，replace 前捕获
const currentActivityId = 'platform_0527'
const currentActivityType = 'platform_0527'
const kocFlow = useKocPromotionFlow()
const account = useAccountContext()
const heatmapAccountKey = account.accountKey
const {
  visible: readingHeatmapVisible,
  setVisible: setReadingHeatmapVisible,
  restore: restoreReadingHeatmapVisibility
} = useReadingHeatmapVisibility(heatmapAccountKey)
const hideReadingHeatmap = () => {
  setReadingHeatmapVisible(false)
  Toast.showToast({
    text: t('component.reading_heatmap.closed'),
    action: { text: t('component.reading_heatmap.go_settings'), onClick: () => void navigateTo('/user#reading-heatmap-setting') },
    duration: 5000
  })
}
const { visible: continueReadingVisible, setVisible: setContinueReadingVisible, restore: restoreContinueReadingVisibility } = useContinueReadingVisibility(heatmapAccountKey)
const hideContinueReading = () => {
  setContinueReadingVisible(false)
  Toast.showToast({
    text: t('page.bookmarks_index.continue_reading.closed'),
    action: { text: t('page.bookmarks_index.continue_reading.go_settings'), onClick: () => void navigateTo('/user#continue-reading-setting') },
    duration: 5000
  })
}
const { collapsed: sidebarCollapsed } = useSidebarCollapsed()
const heatmapPageActive = ref(true)
onActivated(() => {
  restoreReadingHeatmapVisibility()
  restoreContinueReadingVisibility()
  heatmapPageActive.value = true
})
onDeactivated(() => {
  heatmapPageActive.value = false
})
const showReceiveSubscribe = ref(false)
const ordinaryModalOpen = ref(false)

// fork-only：进页清洗 activity query。?q=（设置页顶栏的搜索）也在这一次 replace 里读走并去掉：
// 同一 tick 里发两次 replace，vue-router 会取消前一次，activity 参数就留在地址栏了
const initialSearchQuery = typeof route.query.q === 'string' ? route.query.q.trim() : ''
if (route.query.q) useRouter().replace({ path: route.path, query: { ...route.query, q: undefined }, hash: route.hash })

// 筛选状态 + 纯导航 helper
const {
  filterStatus,
  filterTopicIds,
  filterTopicName,
  filterCollectionId,
  filterCollectionCode,
  filterCollectionName,
  isInTrash,
  isCurrentInboxTab,
  applyTopics,
  applyCollection,
  applyTab
} = useBookmarkFilter()

const activeCollectionCode = ref<string | null>(null)
const activeCollectionId = ref<string | null>(null)
const sourceFilter = ref<{ domain: string; label: string } | null>(null)
const popupSubscriptionCode = computed(() => {
  const code = route.query.sub_code
  return isInboxPath(route.path) && isCurrentInboxTab.value && !rssActive.value && typeof code === 'string' ? code : null
})

// 新订阅入场动画目标（来自 ?nc=code）
const rawNc = route.query.nc
const newCollectionCode = ref<string | null>((Array.isArray(rawNc) ? rawNc[0] : rawNc) || null)

// 列表数据层：分页/滚动/派生/同步
const {
  bookmarks,
  highlights,
  loading,
  ending,
  isTransitioning,
  isFirstLoad,
  localAccountSynced,
  onboardingReady,
  confirmOnboardingEmpty,
  groupedBookmarks,
  bookmarkDataSource,
  isRefreshLoading,
  lastUpdatedText,
  isDataEmpty,
  showList,
  onLoadMore,
  resetBookmarks,
  reloadList,
  handleCellArchive,
  handleCellAliasTitle,
  handleCellBookmarkUpdate,
  handleDelete
} = useBookmarkData(
  {
    filterStatus,
    filterTopicIds,
    filterTopicName,
    filterCollectionId,
    filterCollectionCode,
    filterCollectionName,
    isInTrash,
    isCurrentInboxTab,
    applyTopics,
    applyCollection,
    applyTab
  },
  searchText,
  activeCollectionCode,
  activeCollectionId,
  computed(() => sourceFilter.value?.domain),
  computed(() => !rssActive.value)
)

const canCollections = import.meta.client && haveRequestToken()
const { $powersync } = useNuxtApp()
const localCollections = canCollections && isLocalFirstEnabled() && $powersync ? useLocalCollections() : null
type RestCollection = LocalCollectionItem & { translations?: import('@slax-reader/contracts/collections').CollectionTranslations }
const restSubscribedCollections = ref<RestCollection[]>([])
// REST 路径加载态
const restCollectionsLoading = ref(canCollections && !localCollections)
const restCollectionsReady = ref(false)
let collectionGeneration = 0
const collectionSession = ref<string>()
// 取 isLoading 定动画基线
const subQuery = localCollections ? localCollections.watchSubscribedCollections() : null
const subscribedCollections = subQuery ? subQuery.items : computed(() =>
  restSubscribedCollections.value.map(item => ({
    ...item,
    name: item.translations?.display_name?.[locale.value] || item.name,
    description: item.translations?.description?.[locale.value] || item.description
  }))
)
const showFeedSwitcher = computed(() => canCollections && filterStatus.value === 'inbox' && !searchText.value && subscribedCollections.value.length > 0)
const showContinueReading = computed(
  () => import.meta.client && continueReadingVisible.value && isLocalFirstEnabled() && !!$powersync && !rssActive.value && filterStatus.value === 'inbox' && !searchText.value && !sourceFilter.value
)
const showListToolbar = computed(
  () =>
    !searchText.value &&
    !activeCollectionCode.value &&
    !['highlights', 'starred', 'trashed'].includes(filterStatus.value) &&
    !(filterStatus.value === 'topics' && filterTopicIds.value.length < 1) &&
    !(filterStatus.value === 'collections' && !filterCollectionId.value) &&
    !(isDataEmpty.value && !isTransitioning.value && !sourceFilter.value)
)
const subLoading = subQuery?.isLoading
const loadRestCollections = async () => {
  const generation = ++collectionGeneration
  const token = getUserToken()
  restCollectionsReady.value = false
  restCollectionsLoading.value = true
  try {
    const rows = await request().get<
      Array<{
        id: number
        code: string
        subscription_end_time: string
        subscribed_at: string
        last_read_at: string
        translations?: RestCollection['translations']
        display_name: string
        description: string
        status: number
        type: number
        updated_at: string
        avatar: string
        cancelled: boolean
      }>
    >({ url: RESTMethodPath.COLLECT_SUBSCRIBED_LIST, query: { page: 1, page_size: 100 } })
    if (generation !== collectionGeneration || token !== getUserToken() || !Array.isArray(rows)) return
    restSubscribedCollections.value = rows.map(item => ({
      id: String(item.id),
      code: item.code,
      translations: item.translations,
      name: item.display_name,
      avatar: item.avatar,
      description: item.description,
      owner_id: '',
      type: Number(item.type),
      status: Number(item.status),
      subscription_end_time: item.subscription_end_time,
      subscribed_at: item.subscribed_at,
      is_cancelled: item.cancelled,
      last_read_at: item.last_read_at,
      has_new: false,
      updated_at: item.updated_at
    }))
    collectionSession.value = token
    restCollectionsReady.value = true
  } catch {
    // Failed collection queries cannot prove an empty Inbox.
  } finally {
    if (generation === collectionGeneration) restCollectionsLoading.value = false
  }
}
watch(
  [() => getUserToken(), kocFlow.userId],
  () => {
    collectionGeneration++
    restCollectionsReady.value = false
    restSubscribedCollections.value = []
    collectionSession.value = undefined
    if (haveRequestToken() && !localCollections) void loadRestCollections()
  },
  { flush: 'sync' }
)
const activeCollection = computed(() => {
  if (filterStatus.value !== 'inbox' || searchText.value) return null
  return subscribedCollections.value.find(c => c.code === activeCollectionCode.value) || null
})

const bookmarkOpenedFrom = useState<'bookmarks' | 'inbox_collection' | 'search_result' | 'direct'>('bookmark-opened-from', () => 'bookmarks')
watch(
  [searchText, () => activeCollection.value?.code, filterStatus],
  ([search, collection, filter]) => {
    bookmarkOpenedFrom.value = search ? 'search_result' : collection || filter === 'collections' ? 'inbox_collection' : 'bookmarks'
  },
  { immediate: true, flush: 'sync' }
)

watch(
  () => activeCollection.value?.code,
  (code, previous) => {
    if (code && code !== previous) eventLog({ event_name: 'collection_opened', properties: { collection_id: code, opened_from: 'inbox', surface: 'inbox' } })
  },
  { immediate: true }
)

// fork-only：订阅列表是否已就位
const subscriptionReady = computed(() =>
  localCollections
    ? !subLoading?.value && !subQuery?.isFetching.value && !subQuery?.error.value
    : restCollectionsReady.value && collectionSession.value === getUserToken() && !restCollectionsLoading.value
)
// fork-only：有效订阅数（排除已取消）
const activeSubscribedCount = computed(() => subscribedCollections.value.filter(c => !c.is_cancelled).length)

const isMainInbox = computed(
  () => isInboxPath(route.path) && isCurrentInboxTab.value && !rssActive.value && !searchText.value && !sourceFilter.value && !activeCollectionCode.value && !popupSubscriptionCode.value
)

// inbox 空态三态判断
const { inboxState } = useInboxOnboardingState({
  isCurrentInboxTab: isMainInbox,
  subscribedCount: activeSubscribedCount,
  subscriptionReady,
  isDataEmpty,
  isFirstLoad,
  onboardingReady,
  confirmEmpty: confirmOnboardingEmpty,
  account: account.context
})

usePopupInboxCheckpoint(
  () => isMainInbox.value,
  () => bookmarkDataSource.value === 'local' && onboardingReady.value && !isFirstLoad.value && inboxState.value !== 'A' && !kocFlow.blocksOnboarding.value
)

// 状态 A → 跳转 /onboarding
watch(
  [inboxState, kocFlow.blocksOnboarding, () => route.fullPath],
  ([state, blocked]) => {
    if (state === 'A' && !blocked && isInboxPath(route.path)) navigateTo(kocFlow.returnTarget('/onboarding'), { replace: true })
  },
  { immediate: true }
)

// fork-only：专栏被取消订阅后切回 inbox
watch(
  () => subscribedCollections.value.map(c => c.code),
  codes => {
    if (!subscriptionReady.value) return
    if (activeCollectionCode.value && !codes.includes(activeCollectionCode.value)) selectFeed(null)
  }
)

// snippet 头像统一用主人头像
// local-first 未命中回默认
const ownerInfo = useOwnerInfo()
watch(
  () => activeCollection.value?.code,
  code => ownerInfo.ensureLoaded(code || undefined),
  { immediate: true }
)
const activeOwnerAvatar = computed(() => ownerInfo.resolve(activeCollection.value?.code) ?? (!localCollections ? activeCollection.value?.avatar : undefined))

const feedExpired = computed(() => {
  const end = activeCollection.value?.subscription_end_time
  return !!end && new Date(end).getTime() < Date.now()
})
const feedClosed = computed(() => !!activeCollection.value && activeCollection.value.status !== 1)
const feedBlocked = computed(() => feedExpired.value || feedClosed.value)
const feedExpiredDays = computed(() => {
  const end = activeCollection.value?.subscription_end_time
  if (!end) return 0
  return Math.max(0, Math.floor((Date.now() - new Date(end).getTime()) / 86400000))
})

const isSubscribedToday = computed(() => {
  const start = activeCollection.value?.subscribed_at
  if (!start) return false
  const startDate = new Date(start)
  const now = new Date()
  return startDate.getFullYear() === now.getFullYear() && startDate.getMonth() === now.getMonth() && startDate.getDate() === now.getDate()
})

const subscribedSinceDate = computed(() => {
  const start = activeCollection.value?.subscribed_at
  if (!start) return ''
  return new Intl.DateTimeFormat(locale.value === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' }).format(new Date(start))
})

const feedStatusText = computed(() => {
  if (feedClosed.value) return t('page.bookmarks_index.collection_feed.closed')
  if (feedExpired.value) return t('page.bookmarks_index.collection_feed.expired_days', { count: feedExpiredDays.value })
  if (isSubscribedToday.value) return t('page.bookmarks_index.collection_feed.subscribed_today')
  return t('page.bookmarks_index.collection_feed.subscribed_since', { date: subscribedSinceDate.value })
})
const feedClosedTitle = computed(() => {
  const name = activeCollection.value?.name ?? ''
  return feedClosed.value ? t('page.bookmarks_index.collection_feed.closed_title') : t('page.bookmarks_index.collection_feed.expired_title', { name })
})
const feedClosedDesc = computed(() => (feedClosed.value ? t('page.bookmarks_index.collection_feed.closed_desc') : t('page.bookmarks_index.collection_feed.expired_desc')))

// 当前页跳转；/c/[id] 是 SSR 页，external:true 强制整页跳转，避免 SPA 路由绕过其 SSR 逻辑
const openCollectionHome = () => {
  const code = activeCollection.value?.code
  if (code) navigateTo(eventEntryUrl(`/${locale.value}/c/${code}`, 'inbox'), { external: true })
}

const collectionHomeUrl = computed(() => {
  const code = activeCollection.value?.code
  return code ? eventEntryUrl(`/${locale.value}/c/${code}`, 'inbox') : undefined
})

const collectionBookmarks = computed(() => bookmarks.value as unknown as CollectionBookmarkItem[])

const selectFeed = async (code: string | null, { markRead = true } = {}) => {
  if (searchText.value) searchText.value = ''
  sourceFilter.value = null
  scrollListToTop()
  activeCollectionCode.value = code
  activeCollectionId.value = code ? subscribedCollections.value.find(collection => collection.code === code)?.id || null : null
  if (filterStatus.value !== 'inbox') await applyTab('inbox')
  resetBookmarks()
  if (code && localCollections && markRead) await localCollections.setLastRead(code)
  onLoadMore()
}

onMounted(() => {
  watch(
    () => {
      const code = popupSubscriptionCode.value
      if (!code) return null
      if (!localCollections) return restCollectionsLoading.value ? null : code
      if (subQuery?.error.value) return code
      if (!subscriptionReady.value) return null
      // A missing local subscription is conclusive only after the current account has synced.
      return subscribedCollections.value.some(collection => collection.code === code) || onboardingReady.value ? code : null
    },
    code => {
      if (!code) return
      if (subscriptionReady.value && subscribedCollections.value.some(collection => collection.code === code)) {
        // The Extension has already marked the reminder's cutoff as read.
        void selectFeed(code, { markRead: false })
      }
      void router.replace({ path: route.path, query: { ...route.query, sub_code: undefined }, hash: route.hash })
    },
    { immediate: true }
  )
})

const applySourceFilter = (source: { domain: string; label: string }) => {
  if (filterStatus.value !== 'inbox' || !source.domain) return
  sourceFilter.value = source
  scrollListToTop()
}

const clearSourceFilter = () => {
  sourceFilter.value = null
  scrollListToTop()
}

// 新增项入场动画
// nc 弹簧，其余淡入
const feedAnimateCode = ref<string | null>(null) // 弹簧目标
const feedFadeCodes = ref<string[]>([]) // 淡入目标
let feedInitialized = false // 基线是否已定
let prevFeedCodes: string[] = []

// 本地首查结算即定基线
// 之后新增才播；REST 直接就绪
if (localCollections && subLoading) {
  // feedInitialized 守卫保证只定一次，无需自停
  watch(
    subLoading,
    loading => {
      if (loading || feedInitialized) return
      feedInitialized = true
      prevFeedCodes = subscribedCollections.value.map(c => c.code)
      const nc = newCollectionCode.value // 首屏含 nc 也弹簧
      if (nc && prevFeedCodes.includes(nc)) feedAnimateCode.value = nc
    },
    { immediate: true }
  )
} else {
  feedInitialized = true
}

watch(
  () => subscribedCollections.value.map(c => c.code),
  codes => {
    if (!feedInitialized) return // 等基线落定
    const added = codes.filter(c => !prevFeedCodes.includes(c))
    prevFeedCodes = codes
    if (!added.length) return
    const nc = newCollectionCode.value
    if (nc && added.includes(nc)) feedAnimateCode.value = nc
    const fades = added.filter(c => c !== nc)
    if (localCollections && fades.length) feedFadeCodes.value = [...feedFadeCodes.value, ...fades]
  },
  { immediate: true }
)

// 动画播完：清目标态（一次性）
const onFeedAnimated = (code: string) => {
  if (code === feedAnimateCode.value) feedAnimateCode.value = null
  if (code === newCollectionCode.value) newCollectionCode.value = null
  if (feedFadeCodes.value.includes(code)) feedFadeCodes.value = feedFadeCodes.value.filter(c => c !== code)
}

const { isFirstSyncing, percent: syncPercent, downloaded: syncDownloaded, total: syncTotal } = useLocalSyncProgress()

// 列表布局模式（card / text）
const { listMode } = useListLayoutMode()

// 刷新指示器
const { showRefreshLoading } = useRefreshIndicator(isRefreshLoading)

// 页面级滚动位置
const { y } = useScroll(window, { behavior: 'smooth', throttle: 10 })

// fork-only：analytics sectionMap 含 collections tab
const addLog = () => {
  const sectionMap: Record<string, 'inbox' | 'starred' | 'topics' | 'collections' | 'highlights' | 'archive' | 'trash'> = {
    inbox: 'inbox',
    starred: 'starred',
    topics: 'topics',
    collections: 'collections',
    highlights: 'highlights',
    archive: 'archive',
    trashed: 'trash'
  }

  const section = sectionMap[filterStatus.value] || 'inbox'
  analyticsLog({
    event: 'bookmark_list_view',
    section
  })
}

watch(
  () => !rssActive.value && isInboxPath(route.path) ? route.query.filter || 'inbox' : null,
  filter => {
    if (filter === null) return

    filterStatus.value = `${filter}`
    addLog()
  }
)

watch(filterStatus, (value, oldValue) => {
  if (value === oldValue) {
    return
  }

  if (value !== 'inbox') {
    activeCollectionCode.value = null
    activeCollectionId.value = null
    sourceFilter.value = null
  }

  reloadList()
})

watch(searchText, value => {
  if (value) sourceFilter.value = null
})

// ?q= from another page (e.g. the settings top bar) becomes a search. On a fresh mount the value was
// captured and stripped while preserving campaign params above; the page is kept alive, so later returns to
// /bookmarks read and strip it here. Hooks rather than a route watcher, so a cached instance never
// reacts to another page's URL.
onMounted(() => {
  if (initialSearchQuery) searchText.value = initialSearchQuery
})
// A lazy child may mount after its cached parent has already been activated.
let hasBeenDeactivated = false
onDeactivated(() => {
  hasBeenDeactivated = true
})
onActivated(() => {
  if (!hasBeenDeactivated) return
  const q = typeof route.query.q === 'string' ? route.query.q.trim() : ''
  if (!q) return
  searchText.value = q
  // Keep the current path: a name-based replace would turn the '/' alias into '/bookmarks' and remount the page
  useRouter().replace({ path: route.path, query: { ...route.query, q: undefined } })
})

// fork-only：加载用户后查活动状态
userStore
  .getUserInfo({ refresh: true })
  .then(info => {
    userInfo.value = info
    loadActivityStatus()
  })
  .catch(() => {})

onMounted(() => {
  addLog()
  if (canCollections && !localCollections) loadRestCollections()
  useShareCollectInfo().ensure() // 预取星标合集信息，抹平切换延迟
  // 消费 nc：严格停 Inbox + 抹 URL 防重播（filter 不变不触发切 tab）
  if (newCollectionCode.value) {
    activeCollectionCode.value = null
    useRouter().replace({ query: { ...route.query, nc: undefined } })
  }
})

// 切换前滚顶：虚拟列表基于 window 滚动
// 不归零会沿用旧偏移致错位
const scrollListToTop = () => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })

// 编排动作：选择一组话题（交集）
const selectTopics = async (ids: string[], name = '') => {
  sourceFilter.value = null
  scrollListToTop()
  resetBookmarks()
  await applyTopics(ids, name)
  await onLoadMore()
}

// 编排动作：列表卡片上点了一个标签 → 进标签筛选页，只选这一个
const selectTagFromCell = async (tag: BookmarkTag) => {
  sourceFilter.value = null
  const ids = [String(tag.id)]
  if (filterStatus.value === 'topics') {
    await selectTopics(ids, tag.show_name)
    return
  }
  if (searchText.value) searchText.value = ''
  scrollListToTop()
  resetBookmarks()
  // 先把 ids 摆好，再翻 filterStatus，watch 触发的 reloadList 才会按这组标签加载
  filterTopicIds.value = ids
  filterTopicName.value = tag.show_name
  filterStatus.value = 'topics'
  await applyTopics(ids, tag.show_name)
}

// 编排动作：选择合集
const selectCollection = async (info: { id: number; name: string; code: string } | null) => {
  sourceFilter.value = null
  scrollListToTop()
  resetBookmarks()
  await applyCollection(info)
  await onLoadMore()
}

// 编排动作：切换 tab
const inboxClick = async (type: string, index?: number) => {
  if (type === 'rss') {
    const query = { ...route.query }
    for (const key of ['filter', 'topic_id', 'topic_ids', 'topic_name', 'c_id', 'c_code', 'c_name', 'q']) {
      delete query[key]
    }
    query.view = 'rss'
    await router.replace({ path: route.path, query, hash: route.hash })
    return
  }
  if (searchText.value) {
    searchText.value = ''
    y.value = 0
  }

  if (type !== 'inbox') {
    activeCollectionCode.value = null
    activeCollectionId.value = null
    sourceFilter.value = null
  }

  const matchesBookmarkRoute = !rssActive.value || (route.query.filter || 'inbox') === type
  if (type === filterStatus.value && matchesBookmarkRoute) {
    if (rssActive.value) await router.replace({ path: route.path, query: { ...route.query, view: undefined }, hash: route.hash })
    return
  }

  scrollListToTop()
  resetBookmarks()
  await applyTab(type)

  if (index !== undefined && bookmarksLayout.value?.isSmallScreen()) {
    const button = tabsSidebar.value?.getAllButtons()[index]
    button?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
}

const addUrlSuccess = () => {
  Toast.showToast({
    text: t('common.tips.add_url_success')
  })

  reloadList()
}

const feedbackClick = () => {
  const email = useUserStore().userInfo?.email
  showFeedbackModal({
    reportType: 'parse_error',
    title: '',
    email: email || '',
    params: {
      entry_point: 'inbox'
    }
  })
}

// ─── fork-only：促销/订阅领取活动系统 ────────────────────────────────────

let ordinaryPhase = 'idle'
let ordinaryRefreshPending = false
let ordinaryAlive = true
let ordinaryStatusGeneration = 0
let ordinaryProfileRefreshing = false
const ordinaryDisposedSettlement = shallowRef<() => void>()
const resetOrdinaryPresentation = () => {
  if (ordinaryPhase === 'submitting') ordinaryRefreshPending = true
  ordinaryModalOpen.value = false
  ordinaryPhase = 'idle'
}
watch(
  () => route.path,
  path => {
    if (!isInboxPath(path)) resetOrdinaryPresentation()
  },
  { flush: 'sync' }
)
onDeactivated(resetOrdinaryPresentation)
const refreshOrdinaryProfile = async () => {
  ordinaryRefreshPending = true
  if (ordinaryProfileRefreshing) return
  ordinaryProfileRefreshing = true
  try {
    while (ordinaryAlive && ordinaryRefreshPending) {
      ordinaryRefreshPending = false
      try {
        await userStore.getUserInfo({ refresh: true })
      } catch {
        if (ordinaryRefreshPending) continue
        ordinaryRefreshPending = true
        break
      }
    }
  } finally {
    ordinaryProfileRefreshing = false
  }
}
const loadActivityStatus = async () => {
  if (!import.meta.client) return
  const token = getUserToken()
  const userId = kocFlow.userId.value
  const generation = ++ordinaryStatusGeneration
  const isCurrent = () => ordinaryAlive && token === getUserToken() && userId === kocFlow.userId.value && generation === ordinaryStatusGeneration
  request()
    .post<{ status: boolean }>({
      url: RESTMethodPath.PROMOTION_CHECK_RECEIVE,
      body: { activity_type: currentActivityType }
    })
    .then(res => {
      // 只保留侧栏 promo 入口，去掉自动弹窗
      if (!isCurrent()) return
      showReceiveSubscribe.value = !!res && res.status === false
      if (res?.status === true && !['success', 'submitting'].includes(ordinaryPhase)) ordinaryModalOpen.value = false
    })
    .catch(() => {
      if (isCurrent()) showReceiveSubscribe.value = false
    })
}

const receiveActivity = () => {
  if (!kocFlow.state.value.pending && !kocFlow.blocksOnboarding.value) {
    const userId = kocFlow.userId.value
    const token = getUserToken()
    ordinaryDisposedSettlement.value = () => {
      if (!ordinaryAlive || token !== getUserToken() || userId !== kocFlow.userId.value) return
      void loadActivityStatus()
      void refreshOrdinaryProfile()
      if (userId) postChannelMessage('subscription', { userId })
    }
    ordinaryModalOpen.value = true
  }
}
const ordinaryOutcome = (outcome: string) => {
  ordinaryPhase = outcome
  if (outcome === 'success') {
    ordinaryStatusGeneration++
    showReceiveSubscribe.value = false
    const userId = kocFlow.userId.value
    if (userId) postChannelMessage('subscription', { userId })
    void refreshOrdinaryProfile()
  }
  if (['acknowledged', 'deferred', 'unavailable'].includes(outcome)) ordinaryModalOpen.value = false
  if (outcome === 'unavailable') {
    loadActivityStatus()
    void refreshOrdinaryProfile()
  }
}
watch([kocFlow.userId, () => kocFlow.state.value.pending], () => {
  resetOrdinaryPresentation()
  if (kocFlow.userId.value && !kocFlow.state.value.pending) loadActivityStatus()
  else showReceiveSubscribe.value = false
})
const onSubscriptionChanged = (name: keyof ChannelMessageData, data: Partial<ChannelMessageData>) => {
  if (name === 'subscription' && data.subscription?.userId === kocFlow.userId.value) {
    loadActivityStatus()
    void refreshOrdinaryProfile()
  }
}
const refreshOrdinaryOnFocus = () => {
  if (ordinaryRefreshPending) void refreshOrdinaryProfile()
  if (kocFlow.userId.value && !kocFlow.state.value.pending) void loadActivityStatus()
}
onActivated(refreshOrdinaryOnFocus)
onMounted(() => {
  addChannelMessageHandler(onSubscriptionChanged)
  window.addEventListener('focus', refreshOrdinaryOnFocus)
})
onUnmounted(() => {
  ordinaryAlive = false
  removeChannelMessageHandler(onSubscriptionChanged)
  window.removeEventListener('focus', refreshOrdinaryOnFocus)
})
</script>

<style lang="scss" scoped>
.source-filter-tag {
  display: inline-flex;
  align-items: center;
  max-width: min(100%, 320px);
  padding: 5px 10px;
  border: 1px solid color-mix(in srgb, var(--slax-accent) 24%, var(--slax-border));
  border-radius: 999px;
  background: var(--slax-accent-bg);
  color: var(--slax-accent);
  font-size: 12px;
  line-height: 16px;
}

.source-filter-prefix {
  flex-shrink: 0;
  margin-right: 4px;
}

.source-filter-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-filter-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  overflow: hidden;
  border: 0;
  background: transparent;
  color: currentColor;
  cursor: pointer;
  margin-left: 6px;
  opacity: 1;

  svg {
    width: 12px;
    height: 12px;
    flex: 0 0 12px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
  }
}

.feed-featured-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 24px 0 0;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--slax-border);
  color: var(--slax-text-muted);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.35;
}

.feed-featured-meta {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.feed-featured-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--slax-text);
}

.feed-subscription-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--slax-text-light);
  font-size: 12px;
  font-weight: 400;
  line-height: 1;
  white-space: nowrap;
}

.feed-subscription-meta::before {
  content: '';
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.7;
}

.feed-subscription-meta.expired {
  color: var(--slax-danger, #c44);
}

.feed-featured-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.feed-home-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 7px 0;
  border: none;
  background: transparent;
  color: var(--slax-text-light);
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    color: var(--slax-text-muted);
  }

  svg {
    width: 13px;
    height: 13px;
  }
}

.feed-renew-btn {
  padding: 7px 16px;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius-sm, 8px);
  background: var(--slax-surface);
  color: var(--slax-accent);
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    border-color: color-mix(in srgb, var(--slax-accent) 30%, var(--slax-border));
  }
}

.feed-closed-view {
  --style: flex flex-col items-center justify-center text-center;
  padding: 96px 24px 48px;
}

.feed-closed-icon {
  --style: w-72px h-72px rounded-full mb-24px flex-center;
  background: var(--slax-surface);
  border: 1px solid var(--slax-border);
  color: var(--slax-text-light);

  svg {
    --style: w-32px h-32px;
    opacity: 0.7;
  }
}

.feed-closed-title {
  --style: text-20px font-500 mb-8px;
  color: var(--slax-text);
  font-family: var(--slax-font-serif);
  letter-spacing: 0.01em;
}

.feed-closed-desc {
  --style: m-0 text-14px;
  max-width: 360px;
  line-height: 1.7;
  color: var(--slax-text-light);
  white-space: pre-line;
}

.list-loading-enter-active,
.list-loading-leave-active {
  transition: transform 0.4s;
}

.list-loading-enter-from,
.list-loading-leave-to {
  --style: -translate-y-10px;
}

/* fork-only：侧边栏底部促销图 */
.sidebar-promo {
  /* 水平居中 */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 12px 16px;
  cursor: pointer;

  /* ≤768：不显示促销图 */
  @media (max-width: 768px) {
    display: none;
  }
  transition:
    transform 0.2s ease,
    opacity 0.2s ease;
  width: 100%;

  &:hover {
    transform: scale(1.03);
    opacity: 0.92;
  }

  &:active {
    transform: scale(1.01);
  }

  img {
    display: block;
    width: 100%;
    max-width: 140px;
    height: auto;
    object-fit: contain;
  }
}
</style>
