// BookmarkArticle.vue 集成测试 —— 第五期 Sprint B.1
// 覆盖：渲染（title/source）/ articleStyle 三种风格 /
//      websiteClick / handleHTML（DOMPipeline run）/ handleDrawMark / jumpToHighLight
// 关键约束：
//  - 真实依赖按 phase5-plan §B.1 修订 4 mock 链路（含 ToastType / processors 13+ArticleStyle/DOMPipeline / Toast/CursorToast/ImagePreview）
//  - useArticleDetail vi.mock 全替换返回受控 ref
//  - MarkModal / DwebArticleSelection / 6 个 adapters / registerComponents 全 stub
import { ref } from 'vue'

import BookmarkArticle from '~~/app/components/Article/BookmarkArticle.vue'

import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { mountWithApp } from '~~/tests/setup/mount'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRoute,
  mockUseRoute,
  mockNavigateTo,
  mockRequest,
  mockUseI18n,
  mockUseArticleDetail,
  mockArticleDetailReturn,
  mockToastShowToast,
  mockCursorToastShowToast,
  mockPreviewShowImagePreview,
  articleSelectionInstanceMock
} = vi.hoisted(() => {
  // 注意：vi.hoisted 内不能 import vue（hoist 到 import 之前），但运行时执行已晚于 vue 模块加载完毕，
  // 用 require/dynamic import 都过于复杂；直接用 plain `{value: x}` 然后 spec 里转成真 ref
  const articleDetailReturn = {
    bookmarkId: 1 as number | undefined,
    shareCode: undefined as string | undefined,
    titleRef: { value: 'Test Title' },
    isStarredRef: { value: false },
    allowStarredRef: { value: true },
    allowActionRef: { value: true },
    allowTaggedRef: { value: true },
    bookmarkUserIdRef: { value: 1 }
  }
  const articleSelectionInstanceMock = {
    closeMonitor: vi.fn(),
    drawMark: vi.fn(async () => {}),
    startMonitor: vi.fn(),
    findQuote: vi.fn(),
    isMonitoring: false
  }
  // 真实 vue-i18n 会把 { date } 插值进消息模板；这里手写一份最小映射，
  // 覆盖本文件断言用到的 key，而非只回显 key 本身
  const mockT = vi.fn((k: string, params?: Record<string, unknown>) => {
    if (k === 'page.bookmarks_detail.saved_at' && params?.date) {
      return `First saved on ${params.date}`
    }
    return k
  })
  const mockPost = vi.fn(() => Promise.resolve({}))
  return {
    mockRoute: { path: '/bookmarks/1', query: {} as Record<string, string>, fullPath: '/bookmarks/1', params: {} },
    mockUseRoute: vi.fn(),
    mockNavigateTo: vi.fn(),
    mockRequest: vi.fn(() => ({ get: vi.fn(), post: mockPost })),
    mockPost,
    mockUseI18n: vi.fn(() => ({ t: mockT, locale: ref('en') })),
    mockT,
    mockUseArticleDetail: vi.fn(),
    mockArticleDetailReturn: articleDetailReturn,
    mockToastShowToast: vi.fn(),
    mockCursorToastShowToast: vi.fn(),
    mockPreviewShowImagePreview: vi.fn(),
    articleSelectionInstanceMock
  }
})

mockUseRoute.mockReturnValue(mockRoute)
// useArticleDetail 必须返回真 ref，让模板能自动 unwrap
mockUseArticleDetail.mockImplementation(() => ({
  bookmarkId: mockArticleDetailReturn.bookmarkId,
  shareCode: mockArticleDetailReturn.shareCode,
  title: ref(mockArticleDetailReturn.titleRef.value),
  isStarred: ref(mockArticleDetailReturn.isStarredRef.value),
  allowStarred: ref(mockArticleDetailReturn.allowStarredRef.value),
  allowAction: ref(mockArticleDetailReturn.allowActionRef.value),
  allowTagged: ref(mockArticleDetailReturn.allowTaggedRef.value),
  bookmarkUserId: ref(mockArticleDetailReturn.bookmarkUserIdRef.value)
}))

mockNuxtImport('useRoute', () => mockUseRoute)
mockNuxtImport('navigateTo', () => mockNavigateTo)
mockNuxtImport('request', () => mockRequest)
mockNuxtImport('useI18n', () => mockUseI18n)
// This file verifies the disabled-switch fallback rendering; pin the config so it
// does not silently follow whatever default the active build profile sets.
const mockAppConfig = vi.hoisted(() => ({ lcp: { articleImagePriority: false, anonymousPublicStartup: false } }))
mockNuxtImport('useAppConfig', () => () => mockAppConfig)

vi.mock('~/composables/bookmark/useArticle', () => ({
  useArticleDetail: (...args: unknown[]) => mockUseArticleDetail(...args)
}))

// Stub Toast / CursorToast / ImagePreview 工厂
vi.mock('~/components/Toast', () => ({
  default: { showToast: mockToastShowToast },
  ToastType: { Success: 1, Error: 2, Warning: 3, Info: 4, Normal: 0 }
}))
vi.mock('~/components/CursorToast', () => ({
  default: { showToast: mockCursorToastShowToast }
}))
vi.mock('~/components/ImagePreview', () => ({
  default: { showImagePreview: mockPreviewShowImagePreview }
}))

// Stub Selection 链
vi.mock('~~/app/components/Article/Selection/modal', () => {
  // 必须是真正的 class 才能 new MarkModal(...)
  class MarkModal {
    isPanelExist = vi.fn(() => false)
    showMenus = vi.fn()
    showPanel = vi.fn()
    dismissPanel = vi.fn()
  }
  return { MarkModal }
})

vi.mock('~~/app/components/Article/Selection/DwebArticleSelection', () => {
  class DwebArticleSelection {
    setTranslationSurface = vi.fn()
    closeMonitor = articleSelectionInstanceMock.closeMonitor
    drawMark = articleSelectionInstanceMock.drawMark
    startMonitor = articleSelectionInstanceMock.startMonitor
    findQuote = articleSelectionInstanceMock.findQuote
    isMonitoring = articleSelectionInstanceMock.isMonitoring
  }
  return { DwebArticleSelection }
})

vi.mock('~~/app/components/Article/Selection/adapters', () => ({
  DwebBookmarkProvider: class {},
  DwebEnvironmentAdapter: class {},
  DwebHttpClient: class {},
  DwebI18nService: class {},
  DwebToastService: class {},
  DwebUserProvider: class {}
}))

// Stub registerComponents（CEComponents 副作用）
vi.mock('~~/app/components/Article/CEComponents', () => ({
  registerComponents: vi.fn()
}))

const { pipelineRegistered, pipelineRunCalls } = vi.hoisted(() => ({
  pipelineRegistered: [] as unknown[],
  pipelineRunCalls: [] as unknown[]
}))
vi.mock('~~/app/components/Article/processors', () => {
  class FakeDOMPipeline {
    register(p: unknown) {
      pipelineRegistered.push(p)
      return this
    }
    async run(ctx: unknown) {
      pipelineRunCalls.push(ctx)
    }
  }
  return {
    ArticleStyle: { Default: 'default', Twitter: 'twitter', SocialPost: 'social-post', PhotoSwipeTopic: 'photo-swipe-topic' },
    DOMPipeline: FakeDOMPipeline,
    AnchorProcessor: class {},
    BLANK_FLAG_CLASS: 'blank-flag',
    BlankMarkProcessor: class {},
    ClassIsolationProcessor: class {},
    DetailsProcessor: class {},
    IFrameProcessor: class {},
    ImageProcessor: class {},
    ListProcessor: class {},
    PhotoSwipeProcessor: class {},
    PodcastProcessor: class {},
    SocialPostProcessor: class {},
    SpanProcessor: class {},
    SvgProcessor: class {},
    TableLayoutProcessor: class {},
    TweetProcessor: class {},
    VideoProcessor: class {},
    WechatHeaderProcessor: class {},
    WechatVideoProcessor: class {},
    YoutubeProcessor: class {}
  }
})

vi.mock('@slax-reader/contracts/interface', async () => {
  const actual = await vi.importActual<typeof import('@slax-reader/contracts/interface')>('@slax-reader/contracts/interface')
  return {
    ...actual,
    MarkType: { LINE: 'line', COMMENT: 'comment', REPLY: 'reply', ORIGIN_LINE: 'origin_line', ORIGIN_COMMENT: 'origin_comment' }
  }
})

// BookmarkTags 子组件 stub（避免引入 BookmarkTags spec 的 mock 链）
const stubs = {
  BookmarkTags: { name: 'BookmarkTags', template: '<div class="bookmark-tags-stub" />', props: ['bookmarkId', 'tags', 'readonly', 'variant'] },
  SnapshotArticleSource: {
    name: 'SnapshotArticleSource',
    template: '<div class="article-source-stub" />',
    props: ['url', 'siteName', 'columnName', 'author', 'hostUrl']
  }
}

function buildDetail(overrides: Record<string, unknown> = {}) {
  return {
    bookmark_id: 1,
    title: 'Test Title',
    alias_title: '',
    target_url: 'https://example.com/article',
    content: '<p>Hello</p>',
    byline: 'Author',
    published_at: '2026-01-01T00:00:00.000Z',
    created_at: '2026-01-01T00:00:00.000Z',
    starred: 'unstar',
    archived: 'inbox',
    trashed_at: null,
    tags: [],
    marks: { mark_list: [], user_list: {} },
    ...overrides
  }
}

beforeEach(() => {
  pipelineRunCalls.length = 0
  pipelineRegistered.length = 0
  mockArticleDetailReturn.bookmarkId = 1
  mockArticleDetailReturn.shareCode = undefined
  mockArticleDetailReturn.titleRef.value = 'Test Title'
  mockArticleDetailReturn.isStarredRef.value = false
  mockArticleDetailReturn.allowStarredRef.value = true
  mockArticleDetailReturn.allowActionRef.value = true
  mockArticleDetailReturn.allowTaggedRef.value = true
  mockArticleDetailReturn.bookmarkUserIdRef.value = 1
  mockToastShowToast.mockClear()
  mockCursorToastShowToast.mockClear()
  mockNavigateTo.mockClear()
  mockRoute.query = {}
  articleSelectionInstanceMock.closeMonitor.mockClear()
  articleSelectionInstanceMock.drawMark.mockClear()
  articleSelectionInstanceMock.startMonitor.mockClear()
  articleSelectionInstanceMock.isMonitoring = false
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Article/BookmarkArticle', () => {
  describe('渲染', () => {
    it('renders saved mail with the real non-link Source component', () => {
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail({ target_url: 'slax-newsletter://message/1', site_name: 'Weekly' }) }, global: { stubs: { ...stubs, SnapshotArticleSource: false } } })
      expect(wrapper.get('.article-source').element.tagName).toBe('DIV')
      expect(wrapper.get('.article-source').attributes('href')).toBeUndefined()
      expect(wrapper.find('.article-source-external').exists()).toBe(false)
      expect(wrapper.get('.article-source').text()).toContain('Weekly')
    })

    it('places a Fork link alongside the original Source link only for the Forked detail', async () => {
      const wrapper = mountWithApp(BookmarkArticle, {
        props: { detail: buildDetail() },
        global: { stubs: { ...stubs, SnapshotArticleSource: false } }
      })
      expect(wrapper.get('a.article-source').attributes('href')).toBe('https://example.com/article')
      expect(wrapper.find('.fork-attribution').exists()).toBe(false)

      await wrapper.setProps({
        detail: buildDetail({ has_fork: true, fork: { status: 'available', source_bookmark_uid: 'source-1', display_name: 'Alex' } })
      })
      const provenance = wrapper.get('.article-provenance.is-forked')
      expect(provenance.get('a.article-source').attributes('href')).toBe('https://example.com/article')
      expect(provenance.get('a.fork-attribution').attributes('to')).toBe('/en/b/source-1')
    })

    it('mount → 渲染 .bookmark-article + title + source', () => {
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      expect(wrapper.find('.bookmark-article').exists()).toBe(true)
      expect(wrapper.find('.article-title').text()).toBe('Test Title')
      expect(wrapper.findComponent({ name: 'SnapshotArticleSource' }).props()).toMatchObject({
        url: 'https://example.com/article',
        author: 'Author'
      })
      expect(wrapper.findComponent({ name: 'BookmarkTags' }).props('variant')).toBe('detail')
    })

    it('article-detail v-html 渲染 detail.content 并补 lazy loading', () => {
      const wrapper = mountWithApp(BookmarkArticle, {
        props: { detail: buildDetail({ content: '<img src="x.png"><p>hi</p>' }) },
        global: { stubs }
      })
      const html = wrapper.find('.article-detail .html-text').html()
      expect(html).toContain('loading="lazy"')
    })

    it('updates and resets typography without replacing the marked prose', async () => {
      const wrapper = mountWithApp(BookmarkArticle, {
        props: { detail: buildDetail({ content: '<p><slax-mark>阅读位置</slax-mark> <code>example()</code></p>' }) },
        global: { stubs }
      })
      await flushPromises()
      const prose = wrapper.get('.html-text')
      const mark = prose.get('slax-mark').element
      const runs = pipelineRunCalls.length

      await wrapper.setProps({ appearance: { size: 'large' } })
      expect(prose.attributes('data-reader-size')).toBe('large')
      expect(prose.attributes('data-reader-typeface')).toBeUndefined()
      expect(prose.get('slax-mark').element).toBe(mark)

      await wrapper.setProps({ appearance: { size: 'standard' } })
      expect(prose.attributes('data-reader-size')).toBeUndefined()
      expect(prose.attributes('data-reader-typeface')).toBeUndefined()
      expect(pipelineRunCalls).toHaveLength(runs)
      wrapper.unmount()
    })

    it('allowStarred=false：不渲染 star 按钮（star 已移至 BottomToolbar，BookmarkArticle 内不含 .star）', () => {
      mockArticleDetailReturn.allowStarredRef.value = false
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      expect(wrapper.find('.star').exists()).toBe(false)
    })

    it('isStarred=true：BookmarkArticle 内不含 .star（star 已移至 BottomToolbar）', () => {
      mockArticleDetailReturn.isStarredRef.value = true
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail({ starred: 'star' }) }, global: { stubs } })
      // star 按钮已移至 SnapshotBottomToolbar，BookmarkArticle 内不应存在 .star
      expect(wrapper.find('.star').exists()).toBe(false)
    })

    it('detail.byline 为空：source author 为空', () => {
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail({ byline: '' }) }, global: { stubs } })
      expect(wrapper.findComponent({ name: 'SnapshotArticleSource' }).props('author')).toBe('')
    })
  })

  describe('articleStyle computed', () => {
    // 注意：源码模板 .bookmark-article :class="{ articleStyle }" 是字面量 class（写法 bug），
    // 真正动态的是 .article-detail :class="{ [articleStyle]: true }"
    it('content 以 <slax-photo-swipe-topic> 开头：article-detail 含 photo-swipe-topic class', () => {
      const wrapper = mountWithApp(BookmarkArticle, {
        props: { detail: buildDetail({ content: '<slax-photo-swipe-topic></slax-photo-swipe-topic>' }) },
        global: { stubs }
      })
      expect(wrapper.find('.article-detail').classes()).toContain('photo-swipe-topic')
    })

    it('content 以 <div class="tweet"> 开头：article-detail 含 twitter class', () => {
      const wrapper = mountWithApp(BookmarkArticle, {
        props: { detail: buildDetail({ content: '<div class="tweet">x</div>' }) },
        global: { stubs }
      })
      expect(wrapper.find('.article-detail').classes()).toContain('twitter')
    })

    it('content 普通：article-detail 含 default class', () => {
      const wrapper = mountWithApp(BookmarkArticle, {
        props: { detail: buildDetail({ content: '<p>plain</p>' }) },
        global: { stubs }
      })
      expect(wrapper.find('.article-detail').classes()).toContain('default')
    })
  })

  it('saves a visible paragraph below a figure, then falls back to the figure if it fills the viewport', async () => {
    const wrapper = mountWithApp(BookmarkArticle, {
      props: {
        detail: buildDetail({ content: '<p>Before image</p><figure><img src="/tall.jpg"></figure><p>After image</p>' }),
        translationMode: 'bilingual',
        translationLanguage: 'zh-Hans',
        translationUnits: new Map()
      },
      global: { stubs }
    })
    const viewport = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600)
    try {
      await flushPromises()
      const [before, figure, after] = Array.from(wrapper.get('.bookmark-translation-body').element.children)
      const rect = (top: number, bottom: number) => ({ top, bottom, height: bottom - top }) as DOMRect
      vi.spyOn(before!, 'getBoundingClientRect').mockReturnValue(rect(-200, -120))
      const imageBounds = vi.spyOn(figure!, 'getBoundingClientRect').mockReturnValue(rect(-100, 360))
      const afterBounds = vi.spyOn(after!, 'getBoundingClientRect').mockReturnValue(rect(370, 420))
      expect(wrapper.vm.translatedReadingPosition(60, 'v1')).toEqual({
        index: 2, ratio: 0, paragraph: { index: 1, ratio: 0, bodyVersion: 'v1' }
      })

      imageBounds.mockReturnValue(rect(-140, 660))
      afterBounds.mockReturnValue(rect(670, 720))
      expect(wrapper.vm.translatedReadingPosition(60, 'v1')).toEqual({ index: 1, ratio: 0.25 })
    } finally {
      wrapper.unmount()
      viewport.mockRestore()
    }
  })

  it('restores the relative position in a tall figure after switching back to the original', async () => {
    const wrapper = mountWithApp(BookmarkArticle, {
      props: {
        detail: buildDetail({ content: '<p>Before image</p><figure><img src="/tall.jpg"></figure><p>After image</p>' }),
        translationMode: 'bilingual',
        translationLanguage: 'zh-Hans',
        translationUnits: new Map()
      },
      global: { stubs }
    })
    const viewport = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600)
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    try {
      await flushPromises()
      const [before, figure, after] = Array.from(wrapper.get('.bookmark-translation-body').element.children)
      const rect = (top: number, bottom: number) => ({ top, bottom, height: bottom - top }) as DOMRect
      vi.spyOn(before!, 'getBoundingClientRect').mockReturnValue(rect(-400, -320))
      vi.spyOn(figure!, 'getBoundingClientRect').mockReturnValue(rect(-200, 800))
      vi.spyOn(after!, 'getBoundingClientRect').mockReturnValue(rect(820, 860))
      const anchor = wrapper.vm.translationAnchor()
      expect(anchor).toMatchObject({ index: 1, progress: 0.2 })
      await wrapper.setProps({ translationMode: 'original' })
      vi.spyOn(wrapper.get('.html-text:not(.bookmark-translation-body) figure').element, 'getBoundingClientRect')
        .mockReturnValue(rect(-380, 620))
      wrapper.vm.restoreTranslationAnchor(anchor)
      expect(scroll).toHaveBeenLastCalledWith({ top: -180, behavior: 'instant' })
    } finally {
      wrapper.unmount()
      scroll.mockRestore()
      viewport.mockRestore()
    }
  })

  it('restores the reading line within the same repeated image when the containing paragraph grows', async () => {
    const paragraph = '<p>First.<br><img src="/tall.jpg"><br>Middle.<br><img src="/tall.jpg"><br>Last.</p>'
    const wrapper = mountWithApp(BookmarkArticle, {
      props: {
        detail: buildDetail({ content: paragraph }),
        translationMode: 'bilingual',
        translationLanguage: 'zh-Hans',
        translationUnits: new Map([['p3', { id: 'p3', source: 'Last.', occurrence: 0, text: '最后一段。' }]])
      },
      global: { stubs }
    })
    const rect = (top: number, bottom: number) => ({ top, bottom, height: bottom - top, width: 390 }) as DOMRect
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    try {
      await flushPromises()
      const bilingual = wrapper.get('.bookmark-translation-body p')
      vi.spyOn(bilingual.element, 'getBoundingClientRect').mockReturnValue(rect(-1040, 345))
      vi.spyOn(bilingual.findAll('img')[0]!.element, 'getBoundingClientRect').mockReturnValue(rect(-1025, -925))
      vi.spyOn(bilingual.findAll('img')[1]!.element, 'getBoundingClientRect').mockReturnValue(rect(-895, 105))
      const anchor = wrapper.vm.translationAnchor()
      await wrapper.setProps({ translationMode: 'original' })
      const original = wrapper.get('.html-text:not(.bookmark-translation-body) p')
      vi.spyOn(original.element, 'getBoundingClientRect').mockReturnValue(rect(-1040, 145))
      vi.spyOn(original.findAll('img')[0]!.element, 'getBoundingClientRect').mockReturnValue(rect(-1025, -925))
      const originalImage = vi.spyOn(original.findAll('img')[1]!.element, 'getBoundingClientRect').mockReturnValue(rect(-895, 105))
      wrapper.vm.restoreTranslationAnchor(anchor)
      expect(scroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' })

      // A proportion is needed if switching language also changes the image scale.
      originalImage.mockReturnValue(rect(-440, 60))
      wrapper.vm.restoreTranslationAnchor(anchor)
      expect(scroll).toHaveBeenLastCalledWith({ top: 7.5, behavior: 'instant' })
    } finally {
      wrapper.unmount()
      scroll.mockRestore()
    }
  })

  it('restores the matching blank-line segment rather than the height ratio of the whole paragraph', async () => {
    const first = 'First passage. '.repeat(100).trim()
    const second = 'Second passage. '.repeat(100).trim()
    const wrapper = mountWithApp(BookmarkArticle, {
      props: {
        detail: buildDetail({ content: `<p><span>${first}<br><br>${second}</span></p>` }),
        translationMode: 'bilingual',
        translationLanguage: 'zh-Hans',
        translationUnits: new Map()
      },
      global: { stubs }
    })
    const rect = (top: number, bottom: number) => ({ top, bottom, height: bottom - top, width: 390 }) as DOMRect
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    const viewport = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600)
    let measured: string | undefined
    const rangeBounds = vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
      measured = this.toString()
      return rect(-45, 105)
    })
    try {
      await flushPromises()
      const bilingual = wrapper.get('.bookmark-translation-body p')
      const [firstRun, secondRun] = bilingual.findAll('.translation-source')
      vi.spyOn(bilingual.element, 'getBoundingClientRect').mockReturnValue(rect(-1000, 160))
      vi.spyOn(firstRun!.element.parentElement!, 'getBoundingClientRect').mockReturnValue(rect(-980, -80))
      vi.spyOn(secondRun!.element.parentElement!, 'getBoundingClientRect').mockReturnValue(rect(-20, 160))
      vi.spyOn(secondRun!.element, 'getBoundingClientRect').mockReturnValue(rect(-20, 80))
      const anchor = wrapper.vm.translationAnchor()
      expect(anchor).toMatchObject({ run: { start: first.length, end: first.length + second.length, progress: 0.2 } })
      await wrapper.setProps({ translationMode: 'original' })
      wrapper.vm.restoreTranslationAnchor(anchor)
      expect(measured).toBe(second)
      expect(scroll).toHaveBeenLastCalledWith({ top: -15, behavior: 'instant' })
    } finally {
      wrapper.unmount()
      rangeBounds.mockRestore()
      viewport.mockRestore()
      scroll.mockRestore()
    }
  })

  it.each([
    {
      layout: 'a standalone image',
      precedingText: 'Short passage.',
      precedingHTML: 'Short passage.<br><img src="/diagram.jpg"><br>',
      passageText: 'First passage. '.repeat(100).trim(),
      passageHTML: 'First passage. '.repeat(100).trim(),
      followingHTML: 'Second passage. '.repeat(100).trim()
    },
    {
      layout: 'a run over the marker limit',
      precedingText: '',
      precedingHTML: '',
      passageText: 'First. '.repeat(32),
      passageHTML: '<em>First. </em>'.repeat(32),
      followingHTML: '<strong>Second. </strong>'.repeat(32)
    }
  ])('restores the same run on first entering bilingual from $layout', async ({ precedingText, precedingHTML, passageText, passageHTML, followingHTML }) => {
    const wrapper = mountWithApp(BookmarkArticle, {
      props: { detail: buildDetail({ content: `<p>${precedingHTML}${passageHTML}<br><br>${followingHTML}</p>` }) },
      global: { stubs }
    })
    const rect = (top: number, bottom: number) => ({ top, bottom, height: bottom - top, width: 390 }) as DOMRect
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    const rangeBounds = vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
      const text = this.toString()
      if (text === passageText) return rect(-30, 90)
      if (text === precedingText) return rect(-170, -110)
      return rect(-170, 90)
    })
    try {
      await flushPromises()
      expect(wrapper.find('.bookmark-translation-body').exists()).toBe(false)
      const original = wrapper.get('.html-text:not(.bookmark-translation-body) p')
      vi.spyOn(original.element, 'getBoundingClientRect').mockReturnValue(rect(-240, 1300))
      await wrapper.setProps({ translationLanguage: 'zh-Hans', translationUnits: new Map() })
      expect(wrapper.find('.bookmark-translation-body .translation-source').exists()).toBe(false)

      const anchor = wrapper.vm.translationAnchor()
      expect(anchor).toMatchObject({
        run: { start: precedingText.length, end: precedingText.length + passageText.length, progress: 0.25 }
      })
      await wrapper.setProps({ translationMode: 'bilingual' })
      const source = wrapper.findAll('.translation-source').find(row => row.element.textContent === passageText)
      expect(source).toBeDefined()
      vi.spyOn(source!.element, 'getBoundingClientRect').mockReturnValue(rect(-10, 190))
      wrapper.vm.restoreTranslationAnchor(anchor)
      expect(scroll).toHaveBeenLastCalledWith({ top: 40, behavior: 'instant' })
    } finally {
      wrapper.unmount()
      rangeBounds.mockRestore()
      scroll.mockRestore()
    }
  })

  it.each([
    { tag: 'span', intro: 'Short passage.' },
    { tag: 'q', intro: 'Short quotation.' },
    { tag: 'code', intro: 'pnpm build' }
  ])('keeps the reading line in a short $tag run when blank-line runs after an image are also visible', async ({ tag, intro }) => {
    const first = 'First passage. '.repeat(100).trim()
    const second = 'Second passage. '.repeat(100).trim()
    const content = `<p><${tag} data-reading-intro>${intro}</${tag}><br><img src="/diagram.jpg"><br>${first}<br><br>${second}<br><img src="/next.jpg"><br>Last passage.</p>`
    const wrapper = mountWithApp(BookmarkArticle, {
      props: {
        detail: buildDetail({ content }),
        translationMode: 'bilingual',
        translationLanguage: 'zh-Hans',
        translationUnits: new Map()
      },
      global: { stubs }
    })
    const rect = (top: number, bottom: number) => ({ top, bottom, height: bottom - top, width: 390 }) as DOMRect
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    const viewport = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600)
    let measured: string | undefined
    const rangeBounds = vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
      measured = this.toString()
      return measured === intro ? rect(-20, 40) : rect(150, 250)
    })
    try {
      await flushPromises()
      const bilingual = wrapper.get('.bookmark-translation-body p')
      const introRow = bilingual.get('[data-reading-intro]').element.parentElement!
      const eligible = introRow.classList.contains('translation-source')
      expect(eligible).toBe(tag === 'span')
      const introRun = eligible ? introRow.parentElement! : introRow
      const [firstRun, secondRun, lastRun] = bilingual.findAll('.translation-source').filter(row => row.element !== introRow)
      vi.spyOn(bilingual.element, 'getBoundingClientRect').mockReturnValue(rect(-20, 580))
      const introBounds = vi.spyOn(introRun, 'getBoundingClientRect').mockReturnValue(rect(-20, eligible ? 140 : 40))
      if (eligible) vi.spyOn(introRow, 'getBoundingClientRect').mockReturnValue(rect(-20, 40))
      const firstBounds = vi.spyOn(firstRun!.element.parentElement!, 'getBoundingClientRect').mockReturnValue(rect(250, 360))
      vi.spyOn(firstRun!.element, 'getBoundingClientRect').mockReturnValue(rect(250, 350))
      vi.spyOn(secondRun!.element.parentElement!, 'getBoundingClientRect').mockReturnValue(rect(370, 420))
      vi.spyOn(lastRun!.element.parentElement!, 'getBoundingClientRect').mockReturnValue(rect(540, 580))

      const anchor = wrapper.vm.translationAnchor()
      await wrapper.setProps({ translationMode: 'original' })
      wrapper.vm.restoreTranslationAnchor(anchor)
      expect(measured).toBe(intro)
      expect(scroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' })

      await wrapper.setProps({ translationMode: 'bilingual' })
      introBounds.mockReturnValue(rect(-240, -120))
      firstBounds.mockReturnValue(rect(-10, 120))
      expect(wrapper.vm.translationAnchor()).toMatchObject({ run: { start: intro.length, end: intro.length + first.length } })
    } finally {
      wrapper.unmount()
      rangeBounds.mockRestore()
      viewport.mockRestore()
      scroll.mockRestore()
    }
  })

  describe('交互', () => {
    it('websiteClick：article-url 已移至 SnapshotArticleSource，BookmarkArticle 内不含 .article-url 按钮', async () => {
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      expect(wrapper.find('.article-url').exists()).toBe(false)
    })

    it('star 按钮已移至 SnapshotBottomToolbar，BookmarkArticle 内不含 .star', async () => {
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      expect(wrapper.find('.star').exists()).toBe(false)
    })
  })

  describe('handleHTML + handleDrawMark 流程', () => {
    it('registers 18 processors and runs the DOM pipeline once after mounting', async () => {
      mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      await flushPromises()
      await flushPromises()
      expect(pipelineRegistered.length).toBe(18)
      expect(pipelineRunCalls.length).toBe(1)
    })

    it('handleDrawMark：构造 DwebArticleSelection 后调 drawMark + startMonitor', async () => {
      mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      await flushPromises()
      await flushPromises()
      await flushPromises()
      expect(articleSelectionInstanceMock.drawMark).toHaveBeenCalled()
      expect(articleSelectionInstanceMock.startMonitor).toHaveBeenCalled()
    })
  })

  describe('jumpToHighLight + route.query.highlight', () => {
    it('route.query.highlight 缺失：不调 navigateTo', async () => {
      mockRoute.query = {}
      mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      await flushPromises()
      await flushPromises()
      expect(mockNavigateTo).not.toHaveBeenCalled()
    })

    it('route.query.highlight 命中 mark：navigateTo 清空 query', async () => {
      mockRoute.query = { highlight: 'uuid-1' }
      const detail = buildDetail({
        marks: {
          mark_list: [{ uuid: 'uuid-1', type: 'line', source: [{ type: 'text', path: 'p', start: 0, end: 5 }] }],
          user_list: {}
        }
      })
      // 给 querySelector 一个返回 null 也不抛错
      mountWithApp(BookmarkArticle, { props: { detail }, global: { stubs } })
      await flushPromises()
      await flushPromises()
      await flushPromises()
      expect(mockNavigateTo).toHaveBeenCalledWith({ path: '/bookmarks/1', query: {} })
    })
  })

  describe('onUnmounted', () => {
    it('卸载时：调 articleSelection.closeMonitor + 清理 extraListeners', async () => {
      const wrapper = mountWithApp(BookmarkArticle, { props: { detail: buildDetail() }, global: { stubs } })
      await flushPromises()
      await flushPromises()
      wrapper.unmount()
      expect(articleSelectionInstanceMock.closeMonitor).toHaveBeenCalledTimes(1)
    })
  })
})
