import { defineComponent, h, ref, Suspense } from 'vue'

import DiscoveryPage from '~~/app/pages/discovery.vue'

import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { CollectionDiscovery, DiscoveryArticle, DiscoveryCollection } from '@slax-reader/contracts/collections'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { mountWithApp } from '~~/tests/setup/mount'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { eventLog, showFeedbackModal, showLoginModal } = vi.hoisted(() => ({ eventLog: vi.fn(), showFeedbackModal: vi.fn(), showLoginModal: vi.fn() }))
const data = ref<CollectionDiscovery | null>(null)
const error = ref<Error | null>(null)
mockNuxtImport('useAsyncData', () => async () => ({ data, error }))
mockNuxtImport('useSchemaOrg', () => vi.fn())
mockNuxtImport('useRequestURL', () => () => new URL('https://fixture.test/discovery'))
vi.mock('@/utils/analytics', () => ({ eventLog }))
vi.mock('~/components/Modal', () => ({ showFeedbackModal, showLoginModal }))
const collectionPage = vi.fn()
mockNuxtImport('useRequestFetch', () => () => collectionPage)

const SubscribeStub = defineComponent({
  name: 'SubscribeCollectionButton',
  props: { collectionCode: String, subscribed: Boolean, placement: String, label: String },
  emits: ['update'],
  setup(props, { emit }) {
    return () => h('button', { class: 'subscribe-stub', 'data-code': props.collectionCode, 'data-subscribed': String(props.subscribed), 'data-placement': props.placement, onClick: () => emit('update', !props.subscribed) })
  }
})

const article = (uuid: string, code: string, cover = `https://img.test/${uuid}.jpg`): DiscoveryArticle => ({
  bookmark_uuid: uuid,
  title: `Story ${uuid}`,
  site_name: 'Source',
  url: `https://example.com/${uuid}`,
  cover,
  excerpt: `Excerpt ${uuid}`,
  published_at: '2026-12-06T00:00:00.000Z',
  added_at: '2026-12-07T00:00:00.000Z',
  collection_code: code
})

const collection = (code: string, patch: Partial<DiscoveryCollection> = {}): DiscoveryCollection => ({
  code,
  name: `Name ${code}`,
  description: `About ${code}`,
  avatar: `https://img.test/avatar-${code}.jpg`,
  article_count: 10,
  week_count: 2,
  subscriber_count: 0,
  followed: false,
  recommended: false,
  previews: [{ ...article(`${code}-p`, code), title: `Preview ${code}` }],
  ...patch
})

const fixture = (patch: Partial<CollectionDiscovery> = {}): CollectionDiscovery => ({
  signed_in: false,
  personalized: false,
  generated_at: '2026-12-07T12:00:00.000Z',
  collections: ['A', 'B', 'C', 'D', 'E', 'F'].map(code => collection(code)),
  articles: [article('lead', 'A'), article('a2', 'A'), article('b1', 'B'), article('c1', 'C', ''), article('d1', 'D'), article('e1', 'E'), article('f1', 'F')],
  ...patch
})

enableAutoUnmount(afterEach)

const open = async () => {
  const wrapper = mountWithApp({ render: () => h(Suspense, null, { default: () => h(DiscoveryPage) }) }, {
    attachTo: document.body,
    global: { stubs: { ThemeSwitcher: true, SubscribeCollectionButton: SubscribeStub, Teleport: true } }
  })
  await flushPromises()
  return wrapper
}

describe('Discover page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    data.value = fixture()
    error.value = null
    // The test DOM reports every image as complete at mount; a browser image is still loading then
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('displays translated fields and searches the original and translated copy', async () => {
    const page = fixture()
    page.collections[0]!.translations = {display_name: { en: 'Field Notes', zh: '田野笔记' }}
    page.articles[0]!.title_translations = {en:'Localized lead'}
    data.value = page
    const wrapper = await open()
    expect(wrapper.get('.dp-lead-title a').text()).toBe('Localized lead')
    for (const term of ['Name A','田野笔记','Field Notes']) {
      await wrapper.get('input[type=search]').setValue(term)
      expect(wrapper.text()).toContain('Field Notes')
      expect(wrapper.text()).not.toContain('About B')
    }
    await wrapper.get('input[type=search]').setValue('')
  })

  it.each([true, false])('places the language switch before the account action when signed in is %s', async signedIn => {
    data.value = fixture({ signed_in: signedIn })
    const wrapper = await open()
    const language = wrapper.get('.dp-topbar-right .public-language')
    expect(language.attributes('aria-label')).toBe('Switch to 简体中文')
    expect(language.get('svg[aria-hidden="true"] + span').text()).toBe('简体中文')
    expect(language.element.nextElementSibling).toBe(wrapper.get(signedIn ? '.dp-topbar .is-inbox' : '.dp-topbar .is-primary').element)
  })

  it('shows the front page, the article strip and every Collection cover for an anonymous visitor', async () => {
    const wrapper = await open()
    expect(wrapper.get('.dp-title').text()).toBe('Daily Reader')
    expect(wrapper.get('.dp-mast').text()).not.toContain('SLAX READER')
    expect(wrapper.get('.dp-dateline').text()).toContain('12 new articles this week')
    expect(wrapper.get('.dp-dateline').text()).not.toContain('collections')
    expect(wrapper.get('.dp-lead-title a').attributes('href')).toBe('/en/b/lead?_slax_entry=discovery')
    // Secondary stories need a cover and come from Collections other than the lead's
    expect(wrapper.findAll('.featured-slide .dp-lead-title').slice(1).map(title => title.text())).toEqual(['Story b1', 'Story d1', 'Story e1'])
    expect(wrapper.findAll('.dp-strip-item h3').map(title => title.text())).toEqual(['Story a2', 'Story c1', 'Story f1'])
    const missing = wrapper.findAll('.dp-strip-item')[1]!
    expect(missing.find('.dp-strip-art .da-placeholder').exists()).toBe(true)
    expect(missing.find('.dp-strip-art img').exists()).toBe(false)
    expect(missing.get('.dp-strip-art').attributes('href')).toBe(missing.get('.dp-strip-title a').attributes('href'))
    expect(wrapper.findAll('.dp-wall .discovery-cover')).toHaveLength(6)
    expect(wrapper.find('.dp-topbar .dp-button.is-primary').exists()).toBe(true)
    expect(eventLog).toHaveBeenCalledWith({ event_name: 'screen_viewed', properties: { screen_name: 'discovery', signed_in: false, personalized: false } })
  })

  it('pauses while hovered and starts a full interval after leaving, including at the last story', async () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const wrapper = await open()
      const carousel = wrapper.get('.featured')
      const title = () => carousel.get('.featured-slide.is-current .dp-lead-title').text()
      await vi.advanceTimersByTimeAsync(4000)
      expect(title()).toBe('Story b1')
      await carousel.trigger('pointerenter')
      await carousel.findAll('.featured-position')[3]!.trigger('click')
      expect(carousel.get('.featured-controls').text()).toBe('')
      expect(carousel.findAll('.featured-controls button')).toHaveLength(4)
      expect(carousel.findAll('.featured-position')[3]!.attributes('aria-current')).toBe('true')
      await vi.advanceTimersByTimeAsync(12000)
      expect(title()).toBe('Story e1')
      await carousel.trigger('pointerleave')
      await vi.advanceTimersByTimeAsync(3999)
      expect(title()).toBe('Story e1')
      await vi.advanceTimersByTimeAsync(1)
      expect(title()).toBe('Story lead')
      expect(carousel.get('.featured-position').attributes('aria-current')).toBe('true')
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })

  it('gives the slot of a cover that fails to the next article with a cover, and keeps the failed article in the strip with a placeholder', async () => {
    const wrapper = await open()
    await wrapper.get('.dp-lead-art img').trigger('error')
    expect(wrapper.get('.dp-lead-title a').attributes('href')).toBe('/en/b/a2?_slax_entry=discovery')
    expect(wrapper.findAll('.featured-slide .dp-lead-title').slice(1).map(title => title.text())).toEqual(['Story b1', 'Story d1', 'Story e1'])
    expect(wrapper.findAll('.dp-strip-title').map(title => title.text())).toEqual(['Story lead', 'Story c1', 'Story f1'])
    expect(wrapper.findAll('.dp-strip-art').map(frame => frame.find('img').exists())).toEqual([false, false, true])
    expect(wrapper.get('.dp-strip-art .da-placeholder').exists()).toBe(true)
  })

  it('fades only the edges with more articles', async () => {
    const strip = (await open()).get('.dp-strip')
    Object.defineProperties(strip.element, {
      scrollWidth: { configurable: true, value: 900 },
      clientWidth: { configurable: true, value: 500 }
    })
    const edges = async (offset: number) => {
      strip.element.scrollLeft = offset
      await strip.trigger('scroll')
      return strip.classes().filter(name => name.startsWith('fade-'))
    }
    expect(await edges(0)).toEqual(['fade-right'])
    expect(await edges(200)).toEqual(['fade-left', 'fade-right'])
    expect(await edges(399.75)).toEqual(['fade-left'])
    Object.defineProperty(strip.element, 'clientWidth', { value: 900 })
    expect(await edges(0)).toEqual([])
  })

  it('shows the scrollbar only while scrolling and for 800ms after the last scroll', async () => {
    const strip = (await open()).get('.dp-strip')
    vi.useFakeTimers()
    try {
      expect(strip.classes()).not.toContain('is-scrolling')
      await strip.trigger('scroll')
      await vi.advanceTimersByTimeAsync(500)
      await strip.trigger('scroll')
      await vi.advanceTimersByTimeAsync(799)
      expect(strip.classes()).toContain('is-scrolling')
      await vi.advanceTimersByTimeAsync(1)
      expect(strip.classes()).not.toContain('is-scrolling')
    } finally {
      vi.useRealTimers()
    }
  })

  it('sets the lead in type when no article has a cover', async () => {
    data.value = fixture({ articles: ['lead', 'b1', 'd1'].map(uuid => article(uuid, uuid === 'lead' ? 'A' : uuid[0]!.toUpperCase(), '')) })
    const wrapper = await open()
    expect(wrapper.get('.dp-lead').classes()).toContain('is-text')
    expect(wrapper.find('.dp-lead-art').exists()).toBe(false)
    expect(wrapper.get('.dp-lead-title a').attributes('href')).toBe('/en/b/lead?_slax_entry=discovery')
    expect(wrapper.find('.featured-controls').exists()).toBe(false)
  })

  it('shares one subscription state across every control for a Collection', async () => {
    const wrapper = await open()
    await wrapper.get('.dp-lead .subscribe-stub[data-code="A"]').trigger('click')
    const controls = wrapper.findAll('.subscribe-stub[data-code="A"]')
    // The lead, the strip article a2 and the wall cover
    expect(controls.length).toBe(3)
    expect(wrapper.get('.dp-strip .subscribe-stub[data-code="A"]').attributes('data-placement')).toBe('strip')
    expect(controls.every(control => control.attributes('data-subscribed') === 'true')).toBe(true)
  })

  it('opens a Collection panel from a cover, loads its articles, subscribes from it and returns focus on close', async () => {
    collectionPage.mockResolvedValue({
      list: [{ title: 'Panel B', alias_title: '', bookmark_uuid: 'pb', site_name: 'Source', published_at: '2026-11-20T00:00:00.000Z', starred_at: '2026-12-07T00:00:00.000Z', created_at: '2026-12-07T00:00:00.000Z' }]
    })
    const wrapper = await open()
    const opener = wrapper.findAll('.dp-wall .dc-open')[1]!
    await opener.trigger('click')
    const panel = wrapper.get('.dd-panel')
    expect(panel.attributes('role')).toBe('dialog')
    expect(panel.get('.dd-title').text()).toBe('Name B')
    await flushPromises()
    expect(collectionPage).toHaveBeenCalledWith('/api/collection/B')
    expect(panel.findAll('.dd-item-title').map(title => title.text())).toEqual(['Panel B'])
    expect(panel.get('.dd-item').attributes('href')).toBe('/en/b/pb?_slax_entry=discovery')
    // The test stub for NuxtLink renders its target as an attribute
    expect(panel.get('.dd-all').attributes('to')).toBe('/en/c/B?_slax_entry=discovery')
    // The publication date, as on the Collection page
    expect(panel.get('.dd-item-meta').text()).toBe('Source · 2026-11-20')
    expect(eventLog).toHaveBeenCalledWith({ event_name: 'element_clicked', properties: { screen_name: 'discovery', element_id: 'discovery_collection_open', collection_id: 'B', placement: 'wall' } })
    await panel.get('.subscribe-stub[data-code="B"]').trigger('click')
    expect(wrapper.get('.dp-wall .subscribe-stub[data-code="B"]').attributes('data-subscribed')).toBe('true')
    await wrapper.get('.dd-close').trigger('click')
    expect(wrapper.find('.dd-panel').exists()).toBe(false)
    expect(document.activeElement).toBe(opener.element)
    expect(eventLog).toHaveBeenCalledWith({ event_name: 'discovery_panel_closed', properties: { screen_name: 'discovery', collection_id: 'B', duration_ms: expect.any(Number) } })
  })

  it.each([
    { headingSelector: '.dp-lead-title', targetSelector: '.dp-lead-title', singleLineWhen: 1 },
    { headingSelector: '.dc-name', targetSelector: '.dc-latest', singleLineWhen: 2 }
  ])('updates the single-line state for $targetSelector when $headingSelector wraps and unwraps', async ({ headingSelector, targetSelector, singleLineWhen }) => {
    const resize = new Map<Element, (height: number) => void>()
    vi.stubGlobal('ResizeObserver', class {
      constructor(private callback: (entries: { target: Element, contentRect: { height: number } }[]) => void) {}
      observe(target: Element) {
        resize.set(target, height => this.callback([{ target, contentRect: { height } }]))
      }
      disconnect() {}
    })
    try {
      const wrapper = await open()
      const heading = wrapper.get<HTMLElement>(headingSelector).element
      heading.style.lineHeight = '21.25px'
      const target = wrapper.get(targetSelector)
      for (const lines of [1, 2, 1]) {
        resize.get(heading)!(21.25 * lines)
        await flushPromises()
        expect(target.classes('is-single-line')).toBe(lines === singleLineWhen)
        expect(wrapper.findAll(targetSelector)[1]!.classes('is-single-line')).toBe(false)
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps the strip source separate from the date and omits orphan separators', async () => {
    const host = 'newsletter.pragmaticengineer.com'
    data.value = fixture({
      articles: [
        article('lead', 'A'),
        { ...article('long', 'A'), reason: 'interest', site_name: '', url: `https://${host}/post` },
        { ...article('undated', 'A'), published_at: '' },
        { ...article('no-source', 'A'), site_name: '', url: '' }
      ]
    })
    const wrapper = await open()
    const rows = wrapper.findAll('.dp-strip-item .dp-story-meta')
    expect(rows[0]!.get('.dp-match').text()).toBe('Similar to your saves')
    expect(rows[0]!.get('.dp-source').text()).toBe(host)
    expect(rows[0]!.get('.dp-updated').text()).toMatch(/^· Updated/)
    expect(rows[1]!.text()).toBe('Source')
    expect(rows[2]!.text()).toMatch(/^Updated/)
  })

  it('labels a personalized front page and recommended covers', async () => {
    data.value = fixture({
      signed_in: true,
      personalized: true,
      collections: [collection('A', { recommended: true }), collection('B', { recommended: true }), collection('C', { followed: true })],
      articles: [{ ...article('lead', 'A'), reason: 'interest' }]
    })
    const wrapper = await open()
    expect(wrapper.get('#dp-wall-heading + p').text()).toContain('sorted by your saves')
    expect(wrapper.get('.dp-lead .dp-match').text()).toBe('Similar to your saves')
    expect(wrapper.findAll('.dp-wall .dc-badge').map(badge => badge.text())).toEqual(['For you', 'For you', '+2 this week'])
    expect(wrapper.get('.dp-wall .subscribe-stub[data-code="C"]').attributes('data-subscribed')).toBe('true')
    expect(wrapper.find('.dp-topbar .dp-button.is-primary').exists()).toBe(false)
    expect(wrapper.get('.dp-topbar .dp-button').text()).toBe('My Inbox')
  })

  it('asks an anonymous visitor to sign in before suggesting a topic, and keeps the email link', async () => {
    const wrapper = await open()
    const section = wrapper.get('.dp-suggest')
    expect(section.get('a').attributes('href')).toBe(`mailto:reader@slax.com?subject=${encodeURIComponent('Slax Reader collection topic suggestion')}`)
    await section.get('button').trigger('click')
    expect(showLoginModal).toHaveBeenCalledWith({
      redirect: window.location.href,
      authAttribution: { source_screen: 'discovery', presentation: 'modal', trigger_element_id: 'discovery_suggest_feedback' }
    })
    expect(showFeedbackModal).not.toHaveBeenCalled()
  })

  it('opens the feedback form for a signed-in reader suggesting a topic', async () => {
    data.value = fixture({ signed_in: true })
    const wrapper = await open()
    await wrapper.get('.dp-suggest button').trigger('click')
    expect(showLoginModal).not.toHaveBeenCalled()
    expect(showFeedbackModal).toHaveBeenCalledWith({ reportType: 'parse_error', title: 'Suggest a collection topic', email: '', params: { entry_point: 'inbox' } })
  })

  it('filters the wall and restores it when cleared', async () => {
    const wrapper = await open()
    await wrapper.get('.dp-filter input').setValue('PREVIEW c')
    expect(wrapper.findAll('.dp-wall .dc-open').map(button => button.text())).toEqual(['Name C'])
    const clear = wrapper.get('.dp-filter .search-clear')
    expect(clear.attributes('aria-label')).toBe('Clear filter')
    await clear.trigger('click')
    expect(document.activeElement).toBe(wrapper.get('.dp-filter input').element)
    expect(wrapper.find('.dp-filter .search-clear').exists()).toBe(false)
    expect(wrapper.findAll('.dp-wall .discovery-cover')).toHaveLength(6)
    await wrapper.get('.dp-filter input').setValue('nothing here')
    expect(wrapper.find('.dp-no-match').exists()).toBe(true)
    await wrapper.get('.dp-no-match button').trigger('click')
    expect(wrapper.findAll('.dp-wall .discovery-cover')).toHaveLength(6)
  })

  describe('engagement events', () => {
    const element = (elementId: string, patch: Record<string, unknown> = {}) => ({
      event_name: 'element_clicked',
      properties: { screen_name: 'discovery', element_id: elementId, ...patch }
    })
    // The test DOM would try to follow the link; the page's own listener runs first, in the capture phase
    const keepPage = (event: Event) => event.preventDefault()
    beforeEach(() => document.addEventListener('click', keepPage))
    afterEach(() => document.removeEventListener('click', keepPage))

    it('records which article opens, from where, including a middle click on the picture', async () => {
      const wrapper = await open()
      await wrapper.get('.dp-lead-title a').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_article_open', { bookmark_id: 'lead', collection_id: 'A', placement: 'lead', position: 0, match: false }))
      eventLog.mockClear()
      await wrapper.findAll('.featured-position')[2]!.trigger('click')
      await wrapper.get('.featured-slide.is-current .dp-lead-art').trigger('auxclick', { button: 1 })
      expect(eventLog).toHaveBeenCalledWith(element('discovery_article_open', { bookmark_id: 'd1', collection_id: 'D', placement: 'secondary', position: 1, match: false }))
      eventLog.mockClear()
      // A right click opens the menu, not the article
      await wrapper.findAll('.dp-strip-art')[1]!.trigger('auxclick', { button: 2 })
      expect(eventLog).not.toHaveBeenCalled()
      await wrapper.findAll('.dp-strip-art')[1]!.trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_article_open', { bookmark_id: 'c1', collection_id: 'C', placement: 'strip', position: 1, match: false }))
    })

    it('marks an article chosen for the reader', async () => {
      data.value = fixture({ signed_in: true, personalized: true, articles: [{ ...article('lead', 'A'), reason: 'interest' }] })
      const wrapper = await open()
      await wrapper.get('.dp-lead-title a').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_article_open', { bookmark_id: 'lead', collection_id: 'A', placement: 'lead', position: 0, match: true }))
      expect(eventLog).toHaveBeenCalledWith({ event_name: 'screen_viewed', properties: { screen_name: 'discovery', signed_in: true, personalized: true } })
    })

    it('records an article opened from a Collection panel and the way on to the Collection page', async () => {
      collectionPage.mockResolvedValue({ list: [{ title: 'Panel B', alias_title: '', bookmark_uuid: 'pb', site_name: 'Source', created_at: '2026-12-07T00:00:00.000Z' }] })
      const wrapper = await open()
      await wrapper.findAll('.dp-wall .dc-open')[1]!.trigger('click')
      await flushPromises()
      await wrapper.get('.dd-item').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_article_open', { bookmark_id: 'pb', collection_id: 'B', placement: 'panel', position: 0, match: false }))
      await wrapper.get('.dd-all').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_collection_page_open', { collection_id: 'B' }))
    })

    it('records the Collection a chip opens and where the chip sits', async () => {
      const wrapper = await open()
      await wrapper.get('.dp-lead .dch-open').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_collection_open', { collection_id: 'A', placement: 'lead' }))
      expect(wrapper.get('.dd-title').text()).toBe('Name A')
    })

    it('signs in from the top bar with Discover as the source', async () => {
      const wrapper = await open()
      await wrapper.get('.dp-topbar .dp-button.is-primary').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_sign_in_button'))
      expect(showLoginModal).toHaveBeenCalledWith({
        redirect: window.location.href,
        authAttribution: { source_screen: 'discovery', presentation: 'modal', trigger_element_id: 'discovery_sign_in_button' }
      })
    })

    it('records the suggestion actions and the inbox link', async () => {
      data.value = fixture({ signed_in: true })
      const wrapper = await open()
      await wrapper.get('.dp-suggest a').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_suggest_email'))
      await wrapper.get('.dp-suggest button').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_suggest_feedback'))
      await wrapper.get('.dp-topbar .dp-button').trigger('click')
      expect(eventLog).toHaveBeenCalledWith(element('discovery_inbox_button'))
    })

    it('records a filter once typing settles, with its length and result count but not the text', async () => {
      vi.useFakeTimers()
      try {
        const wrapper = await open()
        const input = wrapper.get('.dp-filter input')
        await input.setValue('nam')
        await input.setValue('Name c ')
        vi.advanceTimersByTime(999)
        expect(eventLog).not.toHaveBeenCalledWith(expect.objectContaining({ event_name: 'discovery_filter_used' }))
        vi.advanceTimersByTime(1)
        expect(eventLog).toHaveBeenCalledWith({ event_name: 'discovery_filter_used', properties: { screen_name: 'discovery', query_length: 6, result_count: 1 } })
        expect(eventLog.mock.calls.filter(([call]) => call.event_name === 'discovery_filter_used')).toHaveLength(1)
        // The same filter again, or an empty one, is not a new search
        await input.setValue('')
        vi.advanceTimersByTime(1000)
        await input.setValue('Name c')
        vi.advanceTimersByTime(1000)
        expect(eventLog.mock.calls.filter(([call]) => call.event_name === 'discovery_filter_used')).toHaveLength(1)
      } finally {
        vi.useRealTimers()
      }
    })

    it('records each scroll depth once, starting with what the first screen shows', async () => {
      // Runs the frame at once; the id 0 means no frame is pending afterwards
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
        callback(0)
        return 0
      })
      vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(2400)
      vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600)
      const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0)
      const depths = () => eventLog.mock.calls.filter(([call]) => call.event_name === 'discovery_scroll_depth').map(([call]) => call.properties.depth)
      try {
        await open()
        expect(depths()).toEqual([25])
        scrollY.mockReturnValue(1200)
        window.dispatchEvent(new Event('scroll'))
        scrollY.mockReturnValue(1000)
        window.dispatchEvent(new Event('scroll'))
        scrollY.mockReturnValue(1790)
        window.dispatchEvent(new Event('scroll'))
        expect(depths()).toEqual([25, 50, 75, 100])
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('records how far the article strip is swiped once it settles, ignoring what showed before any swipe', async () => {
      // Strip items 100px wide every 120px, in a strip 230px wide: the first two show before any swipe
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('dp-strip-item') ? 100 : 0
      })
      vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('dp-strip-item') ? [...this.parentElement!.children].indexOf(this) * 120 : 0
      })
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('dp-strip') ? 230 : 0
      })
      const strip = (scrollLeft: number) => {
        const element = document.querySelector<HTMLElement>('.dp-strip')!
        Object.defineProperty(element, 'scrollLeft', { configurable: true, value: scrollLeft })
        element.dispatchEvent(new Event('scroll'))
      }
      const swipes = () => eventLog.mock.calls.filter(([call]) => call.event_name === 'discovery_strip_scrolled').map(([call]) => call.properties)
      await open()
      vi.useFakeTimers()
      try {
        strip(10)
        vi.advanceTimersByTime(800)
        expect(swipes()).toEqual([])
        strip(60)
        vi.advanceTimersByTime(400)
        strip(130)
        vi.advanceTimersByTime(799)
        expect(swipes()).toEqual([])
        vi.advanceTimersByTime(1)
        expect(swipes()).toEqual([{ screen_name: 'discovery', max_position: 2, item_count: 3 }])
        strip(0)
        vi.advanceTimersByTime(800)
        expect(swipes()).toHaveLength(1)
      } finally {
        vi.useRealTimers()
      }
    })

    it('records each section once as it comes into view', async () => {
      type Notify = (entries: Array<{ target: Element; isIntersecting: boolean }>) => void
      const observed = new Map<Element, Notify>()
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(private notify: Notify) {}
          observe(target: Element) {
            observed.set(target, this.notify)
          }
          unobserve() {}
          disconnect() {}
        }
      )
      try {
        const wrapper = await open()
        const carousel = wrapper.get('.featured').element
        const wall = wrapper.get('[data-discovery-section="wall"]').element
        expect([...observed.keys()].filter(target => target.hasAttribute('data-discovery-section')).map(target => target.getAttribute('data-discovery-section'))).toEqual(['strip', 'wall', 'suggest'])
        observed.get(wall)!([{ target: wall, isIntersecting: false }])
        observed.get(carousel)!([{ target: carousel, isIntersecting: true }])
        await flushPromises()
        await wrapper.findAll('.featured-position')[1]!.trigger('click')
        await wrapper.findAll('.featured-position')[2]!.trigger('click')
        observed.get(wall)!([
          { target: wall, isIntersecting: true },
          { target: wall, isIntersecting: true }
        ])
        const sections = eventLog.mock.calls.filter(([call]) => call.event_name === 'discovery_section_viewed').map(([call]) => call.properties.section)
        expect(sections).toEqual(['lead', 'secondary', 'wall'])
      } finally {
        vi.unstubAllGlobals()
      }
    })
  })

  it('shows topic suggestions below the empty heading without a separate card', async () => {
    data.value = fixture({ collections: [], articles: [] })
    const wrapper = await open()
    const empty = wrapper.get('.dp-empty')
    expect(empty.get('h2').text()).toBe('No collections to browse yet')
    expect(empty.get('p').text()).toBe('What should we collect next?')
    expect(empty.get('button').text()).toBe('Send a suggestion')
    expect(empty.get('a').attributes('href')).toMatch(/^mailto:reader@slax\.com\?/)
    expect(wrapper.find('.dp-suggest').exists()).toBe(false)
    expect(wrapper.find('.dp-lead').exists()).toBe(false)
  })
})
