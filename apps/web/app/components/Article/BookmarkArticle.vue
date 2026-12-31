<template>
  <div class="bookmark-article snapshot" ref="bookmarkArticle" :class="{ [articleStyle]: true }">
    <slot v-if="$slots.header" name="header" />
    <header v-else class="article-header">
      <div v-if="!isPdf || detail.pdf" class="article-provenance" :class="{ 'is-forked': detail.has_fork === true }">
        <SnapshotArticleSource
          v-if="!isPdf && detail.target_url && !detail.target_url.startsWith('slax-pdf://') && !isNewsletterBookmarkTarget(detail.target_url)"
          :url="detail.target_url"
          :site-name="detail.site_name"
          :column-name="(detail as BookmarkArticleDetail & { column_name?: string }).column_name"
          :author="detail.byline"
          :host-url="detail.host_url"
        />
        <SnapshotArticleSource
          v-if="!isPdf && isNewsletterBookmarkTarget(detail.target_url)"
          :site-name="t('newsletter.source')"
          :author="detail.site_name?.trim() || detail.byline"
        />
        <PdfDocumentSource v-if="isPdf && detail.pdf" :pdf="detail.pdf" :url="detail.target_url" :site-name="detail.site_name" :host-url="detail.host_url" :author="pdfAuthor" />
        <SnapshotForkAttribution :has-fork="detail.has_fork === true" :attribution="detail.fork" />
      </div>
      <div v-if="!isPdf || detail.pdf" class="article-divider" />
      <h1 class="article-title" :title="title" :aria-invalid="invalidTitle || undefined" :aria-describedby="invalidTitle ? titleErrorId : undefined">{{ title }}</h1>
      <p v-if="invalidTitle" :id="titleErrorId" class="title-error" role="alert">{{ $t('component.bookmark_cell.title_required') }}</p>
      <BookmarkTags
        v-if="effAllowTagged"
        class="article-tags"
        variant="detail"
        :bookmarkId="bookmarkId || 0"
        :bookmarkUid="bookmarkUid"
        :bookmarkUuid="adapters.tagsBookmarkUuid"
        :data-source="adapters.tagsDataSource ?? 'rest'"
        :tags="detail.tags ?? []"
        :readonly="!ready || !effAllowTagged"
      />
    </header>
    <!-- Status above the body (podcast transcript). Outside .article-detail: marks and processors stay untouched -->
    <slot name="before-body" />
    <template v-if="isPdf">
      <p v-if="!detail.pdf || !PdfReader" class="pdf-load-status" role="status">
        {{ t(pdfLoadError || readerFailed ? 'pdf.load_failed' : 'pdf.loading') }}
        <button v-if="pdfLoadError || readerFailed" @click="retryPdf">{{ t('pdf.retry') }}</button>
      </p>
      <PdfReader v-else :key="detail.pdf.document_id" :pdf="detail.pdf" :marks="pdfMarks" :ready="ready"
        :allow-action="adapters.allowActionOverride ?? allowAction" :bookmark-id="bookmarkId" :bookmark-uid="bookmarkUid"
        :share-code="shareCode" :owner-user-id="bookmarkUserId" :collection="pdfCollection" :adapters="adapters"
        @selection="pdfSelection = $event" @quote="emits('chatBotQuote', $event)" @metadata="pdfMetadata = $event" />
    </template>
    <!-- 保留 .article-detail ref + articleStyle class，processors 管道 / mark 绘制依赖 -->
    <div v-else v-show="!translationVisible" class="article-detail article-body" ref="articleDetail" :class="{ [articleStyle]: true, 'newsletter-body': isNewsletterBookmarkTarget(detail.target_url) }">
      <div ref="articleProse" class="html-text" lang="en" v-article-html="articleHTML"
        :data-reader-size="appearance?.size !== 'standard' ? appearance?.size : undefined"></div>
    </div>
    <div v-if="translationLanguage && translationUnits" v-show="translationVisible" ref="translationDetail" class="article-detail article-body" :class="{ [articleStyle]: true, 'newsletter-body': isNewsletterBookmarkTarget(detail.target_url) }">
      <BookmarkTranslationBody
        :key="translationLanguage"
        :html="articleHTML"
        ref="translationBody"
        :visible="translationVisible"
        :language="translationLanguage"
        :units="translationUnits"
        :paragraphs="translationParagraphs"
        :loading-label="t('snapshot_translation.loading')"
        :retry-label="t('snapshot_translation.retry')"
        :target-url="detail.target_url"
        :article-style="articleStyle"
        :original-prose="articleProse"
        :highlight-label="t('snapshot_translation.open_highlight')"
        :data-reader-size="appearance?.size !== 'standard' ? appearance?.size : undefined"
        @visible-targets="(targets, hasEligible) => emits('translationVisibleTargets', targets, hasEligible)"
        @retry="emits('translationRetry', $event)"
        @screen-lock-update="emits('screenLockUpdate', $event)"
        @open-mark="openTranslationMark"
      />
      <TranslationSelectionMenu
        v-if="translationVisible && translationDetail"
        :key="`${translationMode}:${translationLanguage}`"
        :container="translationDetail"
        :allow-chatbot="adapters.allowChatbot ?? true"
        :resolve-annotation="resolveTranslationAnnotation"
        @quote="emits('chatBotQuote', $event)"
      />
    </div>
    <!-- Content derived from the article (YouTube AI article). Outside .article-detail on purpose:
         the original DOM, marks and processors stay untouched -->
    <slot name="after-body" />
    <slot name="footer">
      <SnapshotArticleFooter v-if="!isPdf || detail.pdf" :via="footerVia" :show-via="footerShowVia" :collection="footerCollection" />
    </slot>
  </div>
</template>

<script lang="ts" setup>
import BookmarkTranslationBody from './BookmarkTranslationBody.vue'
import PdfDocumentSource from './Pdf/PdfDocumentSource.vue'
import TranslationSelectionMenu from './Selection/TranslationSelectionMenu.client.vue'
import BookmarkTags from '~/components/BookmarkTags.vue'
import SnapshotArticleFooter from '~/components/Snapshot/SnapshotArticleFooter.vue'
import SnapshotArticleSource from '~/components/Snapshot/SnapshotArticleSource.vue'
import SnapshotForkAttribution from '~/components/Snapshot/SnapshotForkAttribution.vue'

import { applyArticleImageLoading } from '~/utils/articleImageLoading'
import { isNewsletterBookmarkTarget } from '~/utils/bookmarkSource'
import type { ReaderTypography } from '~/utils/readerTypography'
import { isWechatArticle } from '~/utils/wechatHeader'

import { registerComponents } from './CEComponents'
import { preparePdfRuntime } from './Pdf/runtime'
import { ArticleStyle } from './processors'
import { ArticleSelectionAdaptersKey } from './Selection/injection'
import type { ReaderSelection } from './Selection/ReaderSelection'
import { groupSnapshotImages, snapshotTranslationSourceRange } from './snapshotTranslationBlocks'
import type { MarkDetail } from '@commons/frontend-types/models'
import { type BookmarkTranslationUnit, snapshotTranslationTargets } from '@slax-reader/contracts/bookmark-translation'
import type { QuoteData } from '~/components/Chat/type'
import { useArticleDetail } from '~/composables/bookmark/useArticle'
import { useArticleSelection } from '~/composables/bookmark/useArticleSelection'
import type { BookmarkTranslationMode, BookmarkTranslationParagraphStatus } from '~/composables/bookmark/useBookmarkTranslation'
import { useArticleKatexStyles } from '~/composables/useKatexStyles'
import type { ReadingAnchor } from '~/composables/useReadingPosition'
import { selectProseBlocks, useReflowAnchor } from '~/composables/useReflowAnchor'
import type { ObjectDirective } from 'vue'

const titleErrorId = useId()
const props = defineProps({
  invalidTitle: Boolean,
  translationMode: { type: String as PropType<BookmarkTranslationMode>, default: 'original' },
  translationUnits: Object as PropType<ReadonlyMap<string, BookmarkTranslationUnit>>,
  translationLanguage: { type: String, default: '' },
  translationParagraphs: Object as PropType<ReadonlyMap<string, BookmarkTranslationParagraphStatus>>,
  detail: {
    type: Object as PropType<BookmarkArticleDetail>,
    required: true
  },
  marks: {
    type: Object as PropType<MarkDetail>,
    required: false
  },
  // footer "Shared via X" 署名：留空回退 Slax Reader，/b/[id] 传入 owner 昵称
  footerVia: {
    type: String,
    required: false,
    default: ''
  },
  // footer 左侧署名段是否展示；owner 访问自己的快照时传 false 隐藏
  footerShowVia: {
    type: Boolean,
    required: false,
    default: true
  },
  // footer 合集归属入口
  footerCollection: {
    type: Object as PropType<{ name: string; code: string } | null>,
    required: false,
    default: null
  },
  // 门控渲染与绘制，默认 true
  // LF 传 localReady
  ready: {
    type: Boolean,
    required: false,
    default: true
  },
  pdfLoadError: Boolean,
  appearance: Object as PropType<ReaderTypography>
})

const emits = defineEmits(['translationVisibleTargets', 'translationRetry', 'openTranslationMark', 'screenLockUpdate', 'chatBotQuote', 'retryPdf'])

// 行为注入，默认空=现状
const adapters = inject(ArticleSelectionAdaptersKey, {})

const { t } = useI18n()
const appConfig = useAppConfig()
const { detail, translationMode } = toRefs(props)
const translationVisible = computed(() => translationMode.value === 'bilingual')
const bookmarkArticle = ref<HTMLDivElement>()
const articleDetail = ref<HTMLDivElement>()
const articleProse = ref<HTMLDivElement>()
const translationDetail = ref<HTMLElement>()
// PDF pages retain their own anchor when the column changes width.
useReflowAnchor(computed(() => translationVisible.value ? translationDetail.value : articleProse.value))

watch(() => props.appearance?.size, async () => {
  const prose = articleProse.value
  if (!prose || window.scrollY <= 0) return
  const viewportPoint = window.innerHeight / 4
  const anchor = selectProseBlocks(prose)
    .find(element => {
      const rect = element.getBoundingClientRect()
      return rect.height > 0 && rect.bottom > viewportPoint && rect.top < window.innerHeight
    })
  if (!anchor) return
  const before = anchor.getBoundingClientRect()
  const fraction = Math.max(0, Math.min(1, (viewportPoint - before.top) / before.height))
  await nextTick()
  if (articleProse.value !== prose || !prose.contains(anchor)) return
  const after = anchor.getBoundingClientRect()
  const delta = after.top - before.top + (after.height - before.height) * fraction
  if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: 'instant' })
})
const pdfSelection = shallowRef<ReaderSelection | null>(null)
const isPdf = computed(() => !!props.detail.pdf || ('type' in props.detail && props.detail.type === 'pdf'))
const PdfReader = shallowRef<typeof import('./Pdf/PdfReader.client.vue')['default']>()
const readerFailed = ref(false)
async function prepareReader() {
  readerFailed.value = false
  void preparePdfRuntime().catch(() => {}) // The reader retries and surfaces any remaining error.
  try {
    PdfReader.value = (await import('./Pdf/PdfReader.client.vue')).default
  } catch {
    readerFailed.value = true
  }
}
function retryPdf() {
  if (readerFailed.value) void prepareReader()
  if (props.pdfLoadError) emits('retryPdf')
}
if (import.meta.client) watch(isPdf, value => { if (value) void prepareReader() }, { immediate: true })
const pdfMetadata = shallowRef<{ author?: string }>()
const pdfAuthor = computed(() => props.detail.byline?.trim() || pdfMetadata.value?.author)
watch(
  () => props.detail.pdf?.document_id,
  () => {
    pdfMetadata.value = undefined
  }
)
const pdfMarks = computed(() => (adapters.markSource === 'props' ? props.marks : (props.detail.marks ?? props.marks)))
const pdfCollection = computed(() =>
  'collection_info' in props.detail && props.detail.collection_info
    ? {
        code: props.detail.collection_info.collection_code,
        cb_id: props.detail.collection_info.cb_id
      }
    : undefined
)

// 仅调用一次，模板与 composable 共用
const { bookmarkId, shareCode, bookmarkUid, title, allowTagged, allowAction, bookmarkUserId } = useArticleDetail(detail)
// inject 可覆盖，回退 allowTagged
const effAllowTagged = computed(() => adapters.allowActionOverride ?? allowTagged.value)

const articleStyle = computed(() => {
  const content = (props.detail.content || '').trimStart()
  if (content.indexOf('<slax-photo-swipe-topic>') === 0) {
    return ArticleStyle.PhotoSwipeTopic
  } else if (content.indexOf('<div class=\"tweet\">') === 0) {
    return ArticleStyle.Twitter
  } else if (/^<div\b[^>]*\bclass="[^"]*\bsocial-post\b/.test(content)) {
    // 宽松匹配 class 含 social-post，
    // 避免加 class/属性时误落 Default
    return ArticleStyle.SocialPost
  }

  return ArticleStyle.Default
})

const articleHTML = computed(() => {
  return applyArticleImageLoading(detail.value.content || '', {
    enabled: Boolean(appConfig.lcp?.articleImagePriority),
    wechat: isWechatArticle(detail.value.target_url),
    excludedPresentation: isPdf.value || articleStyle.value === ArticleStyle.PhotoSwipeTopic
  })
})

if (import.meta.server && !isPdf.value) useArticleKatexStyles(detail.value.content || '')

// Adopt matching SSR nodes before processors and marks take ownership of the body.
const vArticleHtml: ObjectDirective<HTMLDivElement, string> = {
  getSSRProps: ({ value }) => ({ innerHTML: value }),
  beforeMount(el, { value }) {
    if (el.innerHTML !== value) el.innerHTML = value
  },
  beforeUpdate(el, { value, oldValue }) {
    if (value !== oldValue) el.innerHTML = value
  }
}

// 划线/评论重逻辑唯一来源
const { articleSelectionRef, handleHTML, findQuote: findHtmlQuote, cleanup } = useArticleSelection({
  detail,
  containerDom: bookmarkArticle,
  monitorDom: articleDetail,
  marks: toRef(props, 'marks'),
  ready: toRef(props, 'ready'),
  articleStyle,
  adapters,
  onChatBotQuote: (data: QuoteData) => emits('chatBotQuote', data),
  onScreenLockUpdate: (locked: boolean) => emits('screenLockUpdate', locked),
  bookmarkId,
  shareCode,
  bookmarkUid,
  allowAction,
  bookmarkUserId
})

// 只调 handleHTML，置 htmlReady
// draw 由 composable watch 触发
onMounted(() => {
  registerComponents()

  nextTick(() => {
    handleHTML()
  })
})

onUnmounted(cleanup)

// The bilingual container survives a language change, but its prose is replaced.
watch([articleSelectionRef, translationVisible, translationDetail, () => props.translationLanguage], ([selection, visible, target]) => {
  selection?.setTranslationSurface(visible ? target : undefined)
}, { flush: 'post' })

const activeSelection = computed<ReaderSelection | null>(() => (props.detail.pdf ? pdfSelection.value : articleSelectionRef.value))
const findQuote = (quote: QuoteData) => (props.detail.pdf ? pdfSelection.value?.findQuote(quote) : findHtmlQuote(quote))
const translationBody = ref<InstanceType<typeof BookmarkTranslationBody>>()

function translationReadingBlocks(translated = translationVisible.value) {
  const current = translated ? translationBody.value?.readingRoot() : articleProse.value
  if (!current) return []
  const occurrences = new Map<string, number>()
  return snapshotTranslationTargets(current).flatMap((node, index) => {
    const source = translated ? translationBody.value?.sourceText(node) : node.textContent
    const text = source?.replace(/\s+/gu, ' ').trim()
    if (!text) return []
    const key = `${node.localName}:${text}`
    const occurrence = occurrences.get(key) ?? 0
    occurrences.set(key, occurrence + 1)
    return [{ node, index, key, occurrence }]
  })
}

function isAtReadingPosition(node: Element, boundary: number) {
  const { top, bottom, height } = node.getBoundingClientRect()
  return bottom > boundary && top < window.innerHeight && height > 0
}

function topLevelViewportAnchor(prose: HTMLElement, boundary: number) {
  const children = Array.from(prose.children)
  const index = children.findIndex(node => isAtReadingPosition(node, boundary))
  if (index < 0) return null
  const { top, height } = children[index]!.getBoundingClientRect()
  const offset = top - boundary
  return { index, offset, progress: Math.max(0, -offset / height), tags: children.map(node => node.localName) }
}

function matchingTopLevelBlock(prose: HTMLElement, { index, tags }: { index: number; tags: string[] }) {
  const children = Array.from(prose.children)
  if (children.length !== tags.length || children.some((node, i) => node.localName !== tags[i])) return
  return children[index]
}

function translatedReadingPosition(boundary: number, bodyVersion: string): Omit<ReadingAnchor, 'percent'> | null {
  const original = articleProse.value
  const translated = outlineProse(true)
  if (!translationVisible.value || !original || !translated) return null

  const sourceChildren = Array.from(original.children)
  const derivedBlocks = translationReadingBlocks()
  const sourceBlocks = translationReadingBlocks(false)
  const ratioAtBoundary = (node: Element) => {
    const { top, height } = node.getBoundingClientRect()
    return Math.min(1, Math.max(0, (boundary - top) / height))
  }
  for (const current of derivedBlocks) {
    if (!isAtReadingPosition(current.node, boundary)) continue
    const matches = sourceBlocks.filter(block => block.key === current.key)
    if (matches.length !== derivedBlocks.filter(block => block.key === current.key).length) continue
    const source = matches[current.occurrence]
    if (!source) continue

    const index = sourceChildren.findIndex(node => node.contains(source.node))
    if (index < 0) continue
    const paragraphRatio = ratioAtBoundary(current.node)
    return {
      index,
      ratio: current.node.parentElement === translated ? paragraphRatio : 0,
      paragraph: { index: source.index, ratio: paragraphRatio, bodyVersion }
    }
  }

  const fallback = topLevelViewportAnchor(translated, boundary)
  return fallback && matchingTopLevelBlock(original, fallback) ? { index: fallback.index, ratio: fallback.progress } : null
}

function outlineProse(translated = translationVisible.value) {
  return translated ? translationDetail.value?.querySelector<HTMLElement>(':scope > .html-text') ?? undefined : articleProse.value
}

const translationBoundary = () => Math.max(0, document.querySelector('.snapshot-topbar')?.getBoundingClientRect().bottom ?? 0)

function imageReadingAnchor(paragraph: Element, boundary: number) {
  for (const [source, images] of groupSnapshotImages(paragraph)) {
    for (const [occurrence, image] of images.entries()) {
      const { top, bottom, width, height } = image.getBoundingClientRect()
      if (width > 0 && height > 0 && top <= boundary && bottom > boundary) {
        return { source, occurrence, count: images.length, progress: (boundary - top) / height }
      }
    }
  }
}

function paragraphRunAnchor(paragraph: Element, boundary: number, key: string, occurrence: number) {
  const anchor = (start: number, end: number, bounds: DOMRect) => {
    const offset = bounds.top - boundary
    const progress = bounds.bottom > boundary ? Math.max(0, -offset / bounds.height) : 0
    return { start, end, offset: Math.max(0, offset), progress }
  }
  const translated = translationVisible.value
    ? paragraph
    : translationReadingBlocks(true).find(block => block.key === key && block.occurrence === occurrence)?.node
  const runs = translated && translationBody.value?.paragraphRuns(translated)
  if (!runs) return
  if (translationVisible.value) {
    const run = runs.find(({ node }) => isAtReadingPosition(node, boundary))
    if (!run) return
    const bounds = run.source.getBoundingClientRect()
    if (bounds.height > 0) return anchor(run.start, run.end, bounds)
    return
  }
  for (const { start, end } of runs) {
    const bounds = snapshotTranslationSourceRange(paragraph, start, end)?.getBoundingClientRect()
    if (bounds && bounds.height > 0 && bounds.bottom > boundary && bounds.top < window.innerHeight) return anchor(start, end, bounds)
  }
}

const translationAnchor = () => {
  const boundary = translationBoundary()
  for (const { node, key, occurrence } of translationReadingBlocks()) {
    const { top, bottom, height } = node.getBoundingClientRect()
    if (bottom <= boundary || top >= window.innerHeight || height === 0) continue
    const offset = top - boundary
    const image = imageReadingAnchor(node, boundary)
    return { key, occurrence, offset, progress: Math.max(0, -offset / height), image, run: image ? undefined : paragraphRunAnchor(node, boundary, key, occurrence) }
  }
  const prose = outlineProse()
  return prose ? topLevelViewportAnchor(prose, boundary) : null
}

const restoreTranslationAnchor = (anchor: ReturnType<typeof translationAnchor>) => {
  if (!anchor) return
  const prose = outlineProse()
  if (!prose) return
  const target = 'key' in anchor
    ? translationReadingBlocks().find(block => block.key === anchor.key && block.occurrence === anchor.occurrence)?.node
    : matchingTopLevelBlock(prose, anchor)
  if (!target) return
  const boundary = translationBoundary()
  if ('image' in anchor && anchor.image) {
    const { source, occurrence, count, progress } = anchor.image
    const images = groupSnapshotImages(target).get(source)
    if (images?.length === count) {
      const { top, width, height } = images[occurrence]!.getBoundingClientRect()
      if (width > 0 && height > 0) {
        window.scrollBy({ top: top + height * progress - boundary, behavior: 'instant' })
        return
      }
    }
  }
  if ('run' in anchor && anchor.run) {
    const { start, end, progress, offset } = anchor.run
    const source = translationVisible.value
      ? translationBody.value?.paragraphRuns(target)?.find(run => run.start === start && run.end === end)?.source
      : snapshotTranslationSourceRange(target, start, end)
    const bounds = source?.getBoundingClientRect()
    if (bounds && bounds.height > 0) {
      window.scrollBy({ top: bounds.top + bounds.height * progress - boundary - offset, behavior: 'instant' })
      return
    }
  }
  const { top, height } = target.getBoundingClientRect()
  const offset = anchor.offset < 0 ? -height * anchor.progress : anchor.offset
  window.scrollBy({ top: top - boundary - offset, behavior: 'instant' })
}

function resolveTranslationAnnotation(range: Range) {
  if (!(adapters.allowActionOverride ?? allowAction.value)) return
  const original = translationBody.value?.resolveSourceRange(range)
  if (original) return articleSelectionRef.value?.describeTranslationSelection(original)
}

const revealTranslationMark = (id: string) => translationBody.value?.revealMark(id) ?? false
const openTranslationMark = (id: string) => {
  if (articleSelectionRef.value?.markItemInfos.value.some(info => info.id === id)) emits('openTranslationMark', id)
}

defineExpose({ findQuote, articleSelection: activeSelection, translationAnchor, restoreTranslationAnchor, revealTranslationMark, translatedReadingPosition, outlineProse })
</script>

<style lang="scss" scoped>
.bookmark-article.snapshot {
  --style: relative;
  // 正文容器宽度与 padding（snapshot §2.2）
  // padding-top: 76px 是从页面顶部算的，已有 52px header padding，故此处只需 24px
  width: var(--slax-content-w);
  max-width: 100%;
  padding: 24px 24px 0;

  @media (max-width: 768px) {
    // H5: 64px - 48px header = 16px
    padding: 16px 16px 0;
  }

  // 清零旧 DetailLayout .detail-container mt-32px 叠加
  :deep(.detail-container) {
    margin-top: 0;
  }
}

.pdf-load-status { padding: 12px 0; color: var(--slax-text-muted); font-size: var(--slax-fs-aux); }
.pdf-load-status button { margin-left: 12px; min-height: 44px; padding: 0 12px; color: var(--slax-accent); border: 1px solid var(--slax-border); border-radius: var(--slax-radius-sm); background: var(--slax-surface-solid); }

.article-header {
  display: flex;
  flex-direction: column;
}

.article-provenance {
  display: contents;

  &.is-forked {
    display: flex;
    align-items: center;
    gap: 12px;

    :deep(.article-source),
    :deep(.pdf-upload-source) {
      min-width: 0;
    }

    :deep(a.fork-attribution:not(:only-child)) {
      max-width: 45%;
    }

    :deep(a.article-source:focus-visible) {
      outline: 2px solid var(--slax-accent);
      outline-offset: 3px;
    }

    @media (max-width: 768px) {
      min-height: 44px;

      :deep(a.article-source) {
        position: relative;
        min-height: 0;

        &::after {
          content: '';
          position: absolute;
          inset-inline: 0;
          top: 50%;
          height: 44px;
          transform: translateY(-50%);
        }
      }
    }
  }
}

.article-divider {
  height: 1px;
  background: var(--slax-border);
  margin: 20px 0 24px;
}

.title-error {
  color: var(--slax-danger);
  font-size: 14px;
}

.article-title {
  // 最多三行，超出省略号
  // 完整标题由 title 悬浮展示
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-family: var(--slax-font-serif);
  font-size: var(--slax-fs-display);
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: -0.02em;
  color: var(--slax-text);
  margin: 0 0 20px;
  border-radius: 4px;
  outline: none;
  transition: box-shadow 0.15s;

  &[contenteditable='true'] {
    // 编辑态解除截断
    display: block;
    -webkit-line-clamp: unset;
    line-clamp: unset;
    overflow: visible;
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--slax-accent) 50%, transparent);
    padding: 2px 6px;
    margin-left: -6px;
    cursor: text;
  }
}

.article-tags {
  margin-top: 20px;
  padding-bottom: 8px;
}

// 占位与标签行等高
.article-tags-placeholder {
  min-height: 28px;
}

// .article-body 是 snapshot 样式钩子，叠加在 .article-detail 上（不替换）
.article-detail.article-body {
  // 清零旧 mt-24px，由容器 padding 控制间距
  margin-top: 0 !important;
  padding-top: 28px;

  // 选区色统一走 --slax-selection
  *::selection {
    background: var(--slax-selection);
  }

  // 正文排版
  :deep(.html-text) {
    p {
      font-size: var(--slax-fs-body);
      line-height: 1.85;
    }

    h2 {
      font-family: var(--slax-font-serif);
      font-size: var(--slax-fs-h2);
      font-weight: 500;
      margin-top: 24px;
    }

    img {
      border-radius: var(--slax-radius-sm);
      margin: 24px auto;
    }

    blockquote {
      border-left: 2px solid var(--slax-accent-soft);
      padding: 4px 20px;
      color: var(--slax-text-muted);
      font-style: italic;
    }

    .img-caption {
      font-size: var(--slax-fs-aux);
      font-weight: 300;
      color: var(--slax-text-light);
      text-align: center;
    }

    &[data-reader-size='small'] { --reader-text-scale: 0.875; }
    &[data-reader-size='large'] { --reader-text-scale: 1.125; }
    &[data-reader-size] {
      font-size: calc(var(--slax-fs-body) * var(--reader-text-scale));

      :is(div, section, article, p, li, blockquote, dt, dd, h6, figcaption):not(pre *, code *, .katex *) {
        font-size: calc(var(--slax-fs-body) * var(--reader-text-scale));
      }

      span:not(.katex, .katex span, pre span, code span) { font-size: inherit; }
      :is(h1, h2) { font-size: calc(var(--slax-fs-h2) * var(--reader-text-scale)); }
      :is(h3, h4, h5) { font-size: calc(var(--slax-fs-brand) * var(--reader-text-scale)); }
      :is(table, td, th) { font-size: calc(var(--slax-fs-meta) * var(--reader-text-scale)); }
    }
  }

  &:deep(slax-mark.hl-flash) {
    text-decoration-color: var(--slax-accent);
    animation: hl-flash 5s ease-out;
  }

  @keyframes hl-flash {
    0% {
      background: color-mix(in srgb, var(--slax-accent) 22%, transparent);
    }
    100% {
      background: var(--slax-accent-bg);
    }
  }

  // 划线样式 token 化（普通详情页生效路径；iframe 路径走 mark.css）
  &:deep(slax-mark) {
    color: inherit;
    transition: all var(--slax-dur-normal);
  }

  // !important 压制插件注入的 CSS
  // 否则划线样式被插件覆盖
  &:deep(slax-mark.slax-mk-stroke) {
    cursor: pointer;
    text-decoration: underline dashed !important;
    text-decoration-color: color-mix(in srgb, var(--slax-accent) 50%, transparent) !important;
    text-decoration-thickness: 1.5px !important;
    text-underline-offset: 6px !important;
    box-decoration-break: clone;
    border-bottom: none !important;
  }

  &:deep(slax-mark.slax-mk-self-stroke) {
    cursor: pointer;
    text-decoration: underline dashed !important;
    text-decoration-color: color-mix(in srgb, var(--slax-accent) 50%, transparent) !important;
    text-decoration-thickness: 1.5px !important;
    text-underline-offset: 6px !important;
    box-decoration-break: clone;
    border-bottom: none !important;
  }

  &:deep(slax-mark.slax-mk-comment) {
    cursor: pointer;
    text-decoration: underline solid !important;
    text-decoration-color: color-mix(in srgb, var(--slax-accent) 50%, transparent) !important;
    text-decoration-thickness: 1.5px !important;
    text-underline-offset: 6px !important;
    box-decoration-break: clone;
    border-bottom: none !important;
  }

  // 划线+评论并存时统一用实线，
  // class 叠加抬高特异性压过 .stroke
  &:deep(slax-mark.slax-mk-comment.slax-mk-stroke) {
    text-decoration: underline solid !important;
    text-decoration-color: color-mix(in srgb, var(--slax-accent) 50%, transparent) !important;
  }

  &:deep(slax-mark.slax-mk-comment.slax-mk-self-stroke) {
    text-decoration: underline solid !important;
    text-decoration-color: color-mix(in srgb, var(--slax-accent) 50%, transparent) !important;
  }

  // 行末评论 icon：尾段渲染
  // 点 icon 可开评论面板
  &:deep(slax-mark.slax-mk-comment.slax-mk-comment-tail) {
    &::after {
      content: '';
      display: inline-block;
      width: 14px;
      height: 14px;
      margin-left: 4px;
      vertical-align: -2px;
      background-color: var(--slax-accent);
      -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14' fill='none' stroke-linejoin='round'><g transform='translate(2.3333, 3)' stroke='black' stroke-width='1.15'><path d='M0,0 L8.66666667,0 C9.0348565,0 9.33333333,0.298476833 9.33333333,0.666666667 L9.33333333,6.33333333 C9.33333333,6.70152317 9.0348565,7 8.66666667,7 L2.33333333,7 L0,8.66666667 L0,0 Z'/></g></svg>")
        no-repeat center / contain;
      mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14' fill='none' stroke-linejoin='round'><g transform='translate(2.3333, 3)' stroke='black' stroke-width='1.15'><path d='M0,0 L8.66666667,0 C9.0348565,0 9.33333333,0.298476833 9.33333333,0.666666667 L9.33333333,6.33333333 C9.33333333,6.70152317 9.0348565,7 8.66666667,7 L2.33333333,7 L0,8.66666667 L0,0 Z'/></g></svg>")
        no-repeat center / contain;
    }
  }

  // hover 任一段，整条划线高亮
  &:deep(slax-mark:hover),
  &:deep(slax-mark.group-hover) {
    text-decoration-color: var(--slax-accent);
    background: var(--slax-accent-bg);
  }

  // 引用高亮；压第三方内联底色
  &:deep(slax-mark.slax-mk-highlighted) {
    background-color: var(--slax-quote-highlight) !important;
    border-radius: 2px;
  }

  &:deep(slax-mark:has(img).slax-mk-stroke),
  &:deep(slax-mark:has(img).slax-mk-comment) {
    border: 1.5px solid var(--slax-accent) !important;
    text-decoration: none;
  }

  &:deep(slax-mark:has(img)) {
    --style: p-0px relative inline-block;

    &::after {
      content: '···';
      --style: absolute h-25px w-25px px-0px rounded-full -right-5px -top-5px line-height-25px text-txt-btn text-meta text-align-center transition-transform duration-normal;
      background-color: color-mix(in srgb, var(--slax-accent) 93%, transparent);
    }

    slax-mark {
      --style: '!p-0';
      &::after {
        --style: content-none;
      }
    }
  }

  &:deep(slax-mark slax-mark) {
    --style: '!border-none';
  }
}
</style>

<!-- eslint-disable-next-line vue-scoped-css/enforce-style-type -->
<style lang="scss">
@use '~~/styles/article/index.scss' as article;
@use '~~/styles/article/github-light.css' as *;

// Reserve the existing card's metadata line, gap, controls and padding/borders.
// Keep the enhanced sticky player outside the annotation root without moving it.
.bookmark-article.snapshot:has(slax-media[data-kind='audio'], > podcast-player-view) {
  --slax-podcast-player-height: calc(13px * 1.4 + 4px + 36px + 22px);

  > .article-detail.article-body {
    position: relative;
    padding-top: calc(28px + var(--slax-podcast-player-height));

    slax-media[data-kind='audio'] {
      position: absolute;
      top: 0;
      right: 0;
      left: 0;
      display: flex;
      align-items: center;
      height: var(--slax-podcast-player-height);

      > audio {
        display: block;
        width: 100%;
        max-width: 440px;
      }
    }
  }

  > podcast-player-view {
    min-height: var(--slax-podcast-player-height);
    margin-bottom: calc(-1 * var(--slax-podcast-player-height));
  }
}

/* 该类下所有样式都是使用入侵的形式去调整，设置时可以根据下方注释的分类来进行对应设置 */

@mixin style($type) {
  @if $type == 'default' {
    @include article.article;
  } @else if $type == 'twitter' {
    @include article.twitter;
  } @else if $type == 'social-post' {
    @include article.social-post;
  } @else if $type == 'photo-swipe-topic' {
    @include article.photo-swipe-topic;
  } @else {
    @include article.article;
  }
}

.article-detail {
  --style: mt-24px hyphens-auto;
  @include article.reset;

  &.default {
    @include style('default');

    &.newsletter-body {
      @include article.newsletter-tables;
    }
  }

  &.twitter {
    @include style('twitter');
  }

  &.social-post {
    @include style('social-post');
  }

  &.photo-swipe-topic {
    @include style('photo-swipe-topic');
  }
}
</style>
