import { mountWithApp } from '../../../setup/mount'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// useUserStore（upstream layer alias）—— 同步工厂返回可控 store
const { useUserStoreMock } = vi.hoisted(() => ({ useUserStoreMock: vi.fn() }))
vi.mock('~/stores/user', () => ({
  useUserStore: useUserStoreMock
}))

// showLoginModal（upstream layer 组件）—— 未登录点击订阅时应被调用（需求 1）
vi.mock('~/components/Modal', () => ({
  showLoginModal: vi.fn()
}))

// Toast（默认导出 + ToastType 命名导出）
vi.mock('~/components/Toast', () => ({
  default: { showToast: vi.fn() },
  ToastType: { Success: 'success', Error: 'error' }
}))

// request() —— 订阅 / 退订
const { requestMock } = vi.hoisted(() => ({
  requestMock: vi.fn(() => ({ post: vi.fn().mockResolvedValue({ subscribe: true }) }))
}))
mockNuxtImport('request', () => requestMock)

// 自动导入：onMounted 内读取 URL / route，doSubscribe 成功后 navigateTo
mockNuxtImport('useRequestURL', () => () => ({ href: 'https://example.com/c/test-code' }))
mockNuxtImport('useRoute', () => () => ({ query: {} }))
const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateMock)

const { eventLog } = vi.hoisted(() => ({ eventLog: vi.fn() }))
mockNuxtImport('eventLog', () => eventLog)

const makeStore = (overrides = {}) => ({
  userInfo: undefined,
  getUserInfo: vi.fn().mockResolvedValue(null),
  ...overrides
})

const importBtn = async () => (await import('~~/app/components/Collection/SubscribeCollectionButton.vue')).default

describe('SubscribeCollectionButton', () => {
  beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear() })
  afterEach(() => { sessionStorage.clear(); vi.useRealTimers() })
  it('renders the visitor button (accent) when not subscribed', async () => {
    useUserStoreMock.mockReturnValue(makeStore())
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, {
      props: { collectionCode: 'test-code', subscribed: false }
    })
    expect(wrapper.find('.collection-action-btn.is-visitor').exists()).toBe(true)
    expect(wrapper.find('.collection-action-btn.is-subscriber').exists()).toBe(false)
  })

  it('shows the decorative plus only on the inline subscribe action', async () => {
    useUserStoreMock.mockReturnValue(makeStore())
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, {
      props: { collectionCode: 'test-code', subscribed: false, compact: true, inline: true, label: 'Subscribe to Science' }
    })
    const button = wrapper.get('.is-visitor')
    expect(button.get('svg').attributes('aria-hidden')).toBe('true')
    expect(button.text()).toBe('Subscribe')
    expect(button.attributes('aria-label')).toBe('Subscribe to Science')
    await wrapper.setProps({ subscribed: true })
    expect(wrapper.get('.collection-action-slot').classes()).toContain('is-inline')
    expect(wrapper.find('svg').exists()).toBe(false)
    expect(wrapper.get('.is-subscriber:not(.cab-sizer) .secondary-text').text()).toBe('Unsubscribe')
    await wrapper.setProps({ subscribed: false, inline: false, inverse: true })
    expect(wrapper.get('.is-visitor').find('svg').exists()).toBe(false)
  })

  it('renders the subscriber button (subscribed · unsubscribe) when subscribed', async () => {
    useUserStoreMock.mockReturnValue(makeStore())
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, {
      props: { collectionCode: 'test-code', subscribed: true }
    })
    expect(wrapper.find('.collection-action-btn.is-subscriber').exists()).toBe(true)
    expect(wrapper.find('.collection-action-btn.is-visitor').exists()).toBe(false)
  })

  it('reserves the revealed width with a hidden, non-interactive sizer so hover cannot reflow the page', async () => {
    useUserStoreMock.mockReturnValue(makeStore())
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, {
      props: { collectionCode: 'test-code', subscribed: true, compact: true }
    })
    const slot = wrapper.get('.collection-action-slot')
    expect(slot.findAll('button:not(.cab-sizer)')).toHaveLength(1)
    const sizer = slot.get('.cab-sizer')
    expect(sizer.attributes('aria-hidden')).toBe('true')
    expect(sizer.attributes('tabindex')).toBe('-1')
    expect(sizer.attributes()).toHaveProperty('disabled')
    expect(sizer.classes()).toEqual(expect.arrayContaining(['is-subscriber', 'is-expanded', 'is-compact']))
    expect(sizer.text()).toContain('Unsubscribe')
  })

  it('subscribes via request().post when a logged-in user clicks', async () => {
    const postMock = vi.fn().mockResolvedValue({ subscribe: true })
    requestMock.mockReturnValue({ post: postMock })
    useUserStoreMock.mockReturnValue(makeStore({ getUserInfo: vi.fn().mockResolvedValue({ id: 1 }) }))
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, {
      props: { collectionCode: 'test-code', subscribed: false }
    })
    await wrapper.find('.collection-action-btn.is-visitor').trigger('click')
    await flushPromises()
    expect(postMock).toHaveBeenCalled()
  })

  // 未登录点订阅→弹登录，不发请求
  // 未登录 getUserInfo 抛错，用 reject 模拟
  it('shows the login modal when an anonymous user clicks subscribe', async () => {
    const { showLoginModal } = await import('~/components/Modal')
    vi.mocked(showLoginModal).mockClear()
    const postMock = vi.fn()
    requestMock.mockReturnValue({ post: postMock })
    useUserStoreMock.mockReturnValue(makeStore({ getUserInfo: vi.fn().mockRejectedValue(new Error('get user info failed')) }))
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, {
      props: { collectionCode: 'test-code', subscribed: false }
    })
    await wrapper.find('.collection-action-btn.is-visitor').trigger('click')
    await flushPromises()
    expect(showLoginModal).toHaveBeenCalled()
    expect(postMock).not.toHaveBeenCalled()
  })

  it('unsubscribes via request().post when a subscriber clicks', async () => {
    const postMock = vi.fn().mockResolvedValue({})
    requestMock.mockReturnValue({ post: postMock })
    useUserStoreMock.mockReturnValue(makeStore())
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, {
      props: { collectionCode: 'test-code', subscribed: true }
    })
    await wrapper.find('.collection-action-btn.is-subscriber').trigger('click')
    await flushPromises()
    expect(postMock).toHaveBeenCalled()
  })
  it('counts intent before authentication lookup and passes the originating collection into the modal', async () => {
    const { showLoginModal } = await import('~/components/Modal')
    const store = makeStore()
    useUserStoreMock.mockReturnValue(store)
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false } })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(eventLog).toHaveBeenCalledExactlyOnceWith({ event_name: 'element_clicked', properties: { screen_name: 'collection', element_id: 'collection_subscribe_button', collection_id: 'Collection123' } })
    expect(eventLog.mock.invocationCallOrder[0]).toBeLessThan(store.getUserInfo.mock.invocationCallOrder[0]!)
    expect(showLoginModal).toHaveBeenCalledWith({ redirect: 'https://example.com/c/test-code?subscribe_after_login=1', authAttribution: { collection_id: 'Collection123', source_screen: 'collection', presentation: 'modal', trigger_element_id: 'collection_subscribe_button' } })
    wrapper.unmount()
  })

  it('does not count a second intent while a logged-in subscription is busy', async () => {
    let finish!: (value: { subscribe: boolean }) => void
    requestMock.mockReturnValue({ post: vi.fn(() => new Promise(resolve => { finish = resolve })) })
    useUserStoreMock.mockReturnValue(makeStore({ getUserInfo: vi.fn().mockResolvedValue({ id: 1 }) }))
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false } })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    await wrapper.get('button').trigger('click')
    expect(eventLog).toHaveBeenCalledTimes(1)
    finish({ subscribe: false })
    await flushPromises()
    wrapper.unmount()
  })

  it('resumes a pending subscription after login without inventing another click', async () => {
    const post = vi.fn().mockResolvedValue({ subscribe: false })
    requestMock.mockReturnValue({ post })
    useUserStoreMock.mockReturnValue(makeStore({ userInfo: { id: 1 } }))
    sessionStorage.setItem('slax_subscribe_after_login', JSON.stringify({ code: 'Collection123', referrer: '' }))
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false } })
    await flushPromises()
    expect(post).toHaveBeenCalledTimes(1)
    expect(eventLog).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('stays on Discover, records a Discover click and refers the subscription to Discover', async () => {
    const post = vi.fn().mockResolvedValue({ subscribe: true })
    requestMock.mockReturnValue({ post })
    useUserStoreMock.mockReturnValue(makeStore({ getUserInfo: vi.fn().mockResolvedValue({ id: 1 }) }))
    Object.defineProperty(window, 'location', { value: new URL('https://reader.test/discovery?x=1'), configurable: true, writable: true })
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false, stayOnPage: true, source: 'discovery', placement: 'article' } })
    vi.useFakeTimers()
    await wrapper.get('button').trigger('click')
    await vi.runAllTimersAsync()
    expect(eventLog).toHaveBeenCalledExactlyOnceWith({
      event_name: 'element_clicked',
      properties: { screen_name: 'discovery', element_id: 'discovery_subscribe_button', collection_id: 'Collection123', placement: 'article' }
    })
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ body: { collect_code: 'Collection123', referrer: 'https://reader.test/discovery' } }))
    expect(wrapper.emitted('update')).toEqual([[true]])
    expect(navigateMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('opens the sign-in modal from Discover with the Discover attribution', async () => {
    const { showLoginModal } = await import('~/components/Modal')
    useUserStoreMock.mockReturnValue(makeStore())
    Object.defineProperty(window, 'location', { value: new URL('https://reader.test/discovery'), configurable: true, writable: true })
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false, stayOnPage: true, source: 'discovery' } })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(showLoginModal).toHaveBeenCalledWith({
      redirect: 'https://example.com/c/test-code?subscribe_after_login=1',
      authAttribution: { source_screen: 'discovery', presentation: 'modal', trigger_element_id: 'discovery_subscribe_button', collection_id: 'Collection123' }
    })
    expect(JSON.parse(sessionStorage.getItem('slax_subscribe_after_login')!)).toEqual({ code: 'Collection123', referrer: 'https://reader.test/discovery' })
    wrapper.unmount()
  })

  it('loads the profile after an email sign-in and resumes the subscription once across buttons', async () => {
    const post = vi.fn().mockResolvedValue({ subscribe: false })
    requestMock.mockReturnValue({ post })
    const getUserInfo = vi.fn().mockResolvedValue({ id: 1 })
    useUserStoreMock.mockReturnValue(makeStore({ userInfo: null, getUserInfo }))
    sessionStorage.setItem('slax_subscribe_after_login', JSON.stringify({ code: 'Collection123', referrer: 'https://reader.test/discovery' }))
    const Btn = await importBtn()
    const first = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false, stayOnPage: true, source: 'discovery' } })
    const second = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false, stayOnPage: true, source: 'discovery' } })
    await flushPromises()
    expect(getUserInfo).toHaveBeenCalledWith({ refresh: true })
    expect(post).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ body: { collect_code: 'Collection123', referrer: 'https://reader.test/discovery' } }))
    expect(sessionStorage.getItem('slax_subscribe_after_login')).toBeNull()
    first.unmount()
    second.unmount()
  })

  it('keeps the pending subscription while the visitor is still signed out', async () => {
    const post = vi.fn()
    requestMock.mockReturnValue({ post })
    useUserStoreMock.mockReturnValue(makeStore({ userInfo: null, getUserInfo: vi.fn().mockRejectedValue(new Error('anonymous')) }))
    const pending = JSON.stringify({ code: 'Collection123', referrer: '' })
    sessionStorage.setItem('slax_subscribe_after_login', pending)
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: false } })
    await flushPromises()
    expect(post).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('slax_subscribe_after_login')).toBe(pending)
    wrapper.unmount()
  })

  it('never treats unsubscribe as subscription intent', async () => {
    requestMock.mockReturnValue({ post: vi.fn().mockRejectedValue(new Error('fixture failure')) })
    useUserStoreMock.mockReturnValue(makeStore())
    const Btn = await importBtn()
    const wrapper = mountWithApp(Btn, { props: { collectionCode: 'Collection123', subscribed: true } })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(eventLog).not.toHaveBeenCalled()
    wrapper.unmount()
  })

})
