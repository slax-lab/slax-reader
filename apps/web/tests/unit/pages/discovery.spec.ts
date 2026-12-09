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

  it('shows the front page, the article strip and every Collection cover for an anonymous visitor', async () => {
    const wrapper = await open()
    expect(wrapper.get('.dp-title').text()).toBe('Daily Reader')
    expect(wrapper.get('.dp-mast').text()).not.toContain('SLAX READER')
    expect(wrapper.get('.dp-dateline').text()).toContain('12 new articles this week')
    expect(wrapper.get('.dp-dateline').text()).not.toContain('collections')
    expect(wrapper.get('.dp-lead-title a').attributes('href')).toBe('/b/lead')
    // Secondary stories need a cover and come from Collections other than the lead's
    expect(wrapper.findAll('.dp-secondary .dp-story-title').map(title => title.text())).toEqual(['Story b1', 'Story d1', 'Story e1'])
    expect(wrapper.findAll('.dp-strip-item h3').map(title => title.text())).toEqual(['Story a2', 'Story c1', 'Story f1'])
    // An article without a cover sets its title in the frame
    expect(wrapper.get('.dp-strip-card').text()).toBe('Story c1')
    expect(wrapper.findAll('.dp-wall .discovery-cover')).toHaveLength(6)
    expect(wrapper.find('.dp-topbar .dp-button.is-primary').exists()).toBe(true)
    expect(eventLog).toHaveBeenCalledWith({ event_name: 'screen_viewed', properties: { screen_name: 'discovery', signed_in: false, personalized: false } })
  })

  it('gives the slot of a cover that fails to the next article with a cover, and sets the failed article as a title card', async () => {
    const wrapper = await open()
    await wrapper.get('.dp-lead-art img').trigger('error')
    expect(wrapper.get('.dp-lead-title a').attributes('href')).toBe('/b/a2')
    expect(wrapper.findAll('.dp-secondary .dp-story-title').map(title => title.text())).toEqual(['Story b1', 'Story d1', 'Story e1'])
    expect(wrapper.findAll('.dp-strip-card').map(card => card.text())).toEqual(['Story lead', 'Story c1'])
    expect(wrapper.findAll('.dp-strip-title').map(title => title.text())).toEqual(['Story f1'])
  })

  it('sets the lead in type when no article has a cover', async () => {
    data.value = fixture({ articles: ['lead', 'b1', 'd1'].map(uuid => article(uuid, uuid === 'lead' ? 'A' : uuid[0]!.toUpperCase(), '')) })
    const wrapper = await open()
    expect(wrapper.get('.dp-lead').classes()).toContain('is-text')
    expect(wrapper.find('.dp-lead-art').exists()).toBe(false)
    expect(wrapper.get('.dp-lead-title a').attributes('href')).toBe('/b/lead')
    expect(wrapper.find('.dp-secondary').exists()).toBe(false)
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
    expect(panel.get('.dd-item').attributes('href')).toBe('/b/pb')
    // The publication date, as on the Collection page
    expect(panel.get('.dd-item-meta').text()).toBe('Source · 2026-11-20')
    expect(eventLog).toHaveBeenCalledWith({ event_name: 'element_clicked', properties: { screen_name: 'discovery', element_id: 'discovery_collection_open', collection_id: 'B' } })
    await panel.get('.subscribe-stub[data-code="B"]').trigger('click')
    expect(wrapper.get('.dp-wall .subscribe-stub[data-code="B"]').attributes('data-subscribed')).toBe('true')
    await wrapper.get('.dd-close').trigger('click')
    expect(wrapper.find('.dd-panel').exists()).toBe(false)
    expect(document.activeElement).toBe(opener.element)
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
    expect(showLoginModal).toHaveBeenCalledWith({ redirect: window.location.href })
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
    await wrapper.get('.dp-filter input').setValue('nothing here')
    expect(wrapper.find('.dp-no-match').exists()).toBe(true)
    await wrapper.get('.dp-no-match button').trigger('click')
    expect(wrapper.findAll('.dp-wall .discovery-cover')).toHaveLength(6)
  })

  it('explains an empty pool', async () => {
    data.value = fixture({ collections: [], articles: [] })
    const wrapper = await open()
    expect(wrapper.find('.dp-empty').exists()).toBe(true)
    expect(wrapper.find('.dp-lead').exists()).toBe(false)
  })
})
