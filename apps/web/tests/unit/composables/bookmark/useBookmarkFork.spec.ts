import { computed, reactive, ref } from 'vue'

import SnapshotForkButton from '~/components/Snapshot/SnapshotForkButton.vue'

import { bindSnapshotEmail, consumeSnapshotSaveFeedback, finishSnapshotEmail, finishSnapshotSave, startSnapshotSave } from '~/utils/bookmarkFork'

import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { useBookmarkFork } from '~/composables/bookmark/useBookmarkFork'
import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ post: vi.fn(), login: vi.fn(), toast: vi.fn(), navigate: vi.fn(), user: null as any }))
vi.mock('~/stores/user', () => ({ useUserStore: () => mocks.user }))
vi.mock('~/composables/useAccountContext', () => ({ useAccountContext: () => ({ sync: () => {}, context: computed(() => ({ generation: mocks.user.generation, serverUserId: mocks.user.serverUserId })), token: ref('test-session') }) }))
const cookies = vi.hoisted(() => new Map<string, string>())
vi.mock('@vueuse/integrations/useCookies', () => ({
  useCookies: () => ({
    get: (key: string) => cookies.get(key),
    set: (key: string, value: string) => cookies.set(key, value),
    remove: (key: string) => cookies.delete(key)
  })
}))
vi.mock('~/utils/request', () => ({ request: () => ({ post: mocks.post }) }))
vi.mock('~/components/Modal', () => ({ showLoginModal: mocks.login }))
vi.mock('~/components/Toast', () => ({ default: { showToast: mocks.toast }, ToastType: { Error: 'error' } }))
mockNuxtImport('navigateTo', () => mocks.navigate)
mockNuxtImport('useI18n', () => () => ({ t: (key: string, values?: { email?: string }) => values?.email ? `${key} ${values.email}` : key }))

beforeEach(() => {
  vi.clearAllMocks()
  cookies.clear()
  useRuntimeConfig().public.PUBLIC_BASE_URL = 'https://reader.test'
  mocks.user = reactive({ isLogin: true, userInfo: { userId: 1, email: 'reader@example.test' }, serverUserId: 1, generation: 0 })
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
})
const sourceUuid = '00000000-0000-4000-8000-000000000001'
const deferred = () => { let resolve!: (value: any) => void; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const mountButton = (status: 'pending' | 'success' | 'failed' | null = null, source = 'source') => mount(SnapshotForkButton, {
  props: { bookmarkUid: source, viewerForkStatus: status },
  global: { mocks: { $t: (key: string) => key } }
})

it('blocks offline and anonymous saves using existing feedback', async () => {
  const action = useBookmarkFork()
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
  await action.fork(sourceUuid)
  expect(mocks.post).not.toHaveBeenCalled()
  expect(action.error.value).toBe('bookmark_fork.offline')
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  mocks.user.isLogin = false
  await action.fork(sourceUuid)
  expect(mocks.login).toHaveBeenCalledExactlyOnceWith({
    redirect: expect.stringContaining('slax_save='),
    onDismiss: expect.any(Function),
    authAttribution: {
      source_screen: 'detail',
      presentation: 'modal',
      trigger_element_id: 'snapshot_save_button',
      source_bookmark_id: sourceUuid
    }
  })
  expect(mocks.post).not.toHaveBeenCalled()
})

it('attributes anonymous and signed-in clicks to the same source snapshot', async () => {
  const button = mountButton(null, sourceUuid)
  expect(button.get('button').attributes('data-analytics-element')).toBe('snapshot_save_button')
  expect(button.get('button').attributes('data-analytics-source-bookmark-id')).toBe(sourceUuid)

  mocks.user.isLogin = false
  await button.get('button').trigger('click')
  expect(mocks.login).toHaveBeenCalledWith(expect.objectContaining({
    authAttribution: expect.objectContaining({ source_bookmark_id: sourceUuid })
  }))
  expect(mocks.post).not.toHaveBeenCalled()

  mocks.login.mock.calls[0][0].onDismiss()
  mocks.user.isLogin = true
  mocks.post.mockResolvedValueOnce({ bmId: '' })
  await button.get('button').trigger('click')
  await flushPromises()
  expect(mocks.login).toHaveBeenCalledOnce()
  expect(mocks.post).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    url: '/v1/bookmark/add_url',
    body: { target_url: `https://reader.test/b/${sourceUuid}`, tags: [], snapshot_save: true }
  }))
  button.unmount()
})

it('uses add_url admission without requiring a destination UUID; shares request and saved state', async () => {
  const a = mountButton(), b = mountButton()
  const pending = deferred()
  mocks.post.mockReturnValueOnce(pending.promise)
  await a.get('button').trigger('click')
  await b.get('button').trigger('click')
  expect(mocks.post).toHaveBeenCalledOnce()
  expect(mocks.post.mock.calls[0][0]).toMatchObject({ url: '/v1/bookmark/add_url', body: { target_url: 'https://reader.test/b/source', tags: [], snapshot_save: true } })
  expect(b.get('button').attributes('aria-disabled')).toBe('true')
  pending.resolve({ bmId: '' })
  await flushPromises()
  expect(a.get('button').text()).toBe('bookmark_fork.submitting')
  expect(a.get('button').attributes('aria-disabled')).toBe('true')
  expect(b.get('button').attributes('aria-disabled')).toBe('true')
  expect(a.get('button').attributes('aria-busy')).toBe('true')
  await a.setProps({ viewerForkStatus: 'success' })
  expect(a.get('button').attributes('aria-busy')).toBe('false')
  expect(a.get('button').element.disabled).toBe(true)
  await a.get('button').trigger('click')
  expect(mocks.navigate).not.toHaveBeenCalled()
  expect(mocks.post).toHaveBeenCalledOnce()
  expect(a.text()).not.toContain('bookmark_fork.email_sent')
  expect(a.find('[role=tooltip]').exists()).toBe(false)
  a.unmount(); b.unmount()
})

it.each([
  ['reader@example.test', 'bookmark_fork.email_sent_to reader@example.test'],
  [undefined, 'bookmark_fork.email_sent'],
  ['apple@appleid.apple.com', 'bookmark_fork.email_sent']
])('uses the current profile or generic copy after Save succeeds (%s)', async (email, expected) => {
  vi.useFakeTimers()
  const button = mountButton()
  mocks.user.userInfo = email ? { userId: 1, email } : null
  // A signed-in callback can submit before the profile is loaded.
  mocks.post.mockResolvedValueOnce({ bmId: '', fork_receipt: 'queued_generic' })
  try {
    await button.get('button').trigger('click')
    await flushPromises()
    expect(button.find('.fork-email-toast').exists()).toBe(false)
    await button.setProps({ viewerForkStatus: 'success' })
    expect(button.find('[role=tooltip]').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(600)
    expect(button.get('.fork-email-toast').text()).toBe(expected)
    expect(button.find('[role=tooltip]').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(6000)
    expect(button.find('.fork-email-toast').exists()).toBe(false)
    expect(button.find('[role=tooltip]').exists()).toBe(false)
  } finally {
    button.unmount()
    vi.useRealTimers()
  }
})

it('presents a text-only mobile confirmation, then dismisses it and restores focus', async () => {
  vi.useFakeTimers()
  const portal = document.createElement('div')
  portal.id = 'snapshot-fork-card'
  document.body.append(portal)
  const dock = new DOMWrapper(portal)
  const wrapper = mount(SnapshotForkButton, {
    attachTo: document.body,
    props: { bookmarkUid: sourceUuid, viewerForkStatus: null, mobile: true },
    global: { mocks: { $t: (key: string) => key } }
  })
  try {
    const button = dock.get('.fork-card .fork-button')
    expect(dock.find('.fork-card svg').exists()).toBe(false)
    button.element.focus()
    expect(document.activeElement).toBe(button.element)
    mocks.post.mockResolvedValueOnce({ bmId: '', fork_receipt: 'queued_generic' })
    await button.trigger('click')
    await flushPromises()
    await wrapper.setProps({ viewerForkStatus: 'success' })
    await flushPromises()
    const card = dock.get('.fork-card')
    expect(card.text()).toContain('bookmark_fork.saved_copy')
    expect(card.text()).toContain('reader@example.test')
    expect(card.find('svg, button, a').exists()).toBe(false)
    expect(document.activeElement).toBe(card.element)
    await vi.advanceTimersByTimeAsync(5999)
    expect(dock.find('.fork-card').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(dock.find('.fork-card').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('.fork-toolbar .fork-button').element)
  } finally {
    wrapper.unmount()
    portal.remove()
    vi.useRealTimers()
  }
})

it.each(['pending', 'success'] as const)('uses persisted %s from page detail and supports deliberate URL refresh', async status => {
  const button = mountButton(status)
  expect(button.get('button').attributes('aria-disabled')).toBe('true')
  expect(button.get('button').element.disabled).toBe(status === 'success')
  await button.get('button').trigger('click')
  expect(mocks.navigate).not.toHaveBeenCalled()
  expect(mocks.post).not.toHaveBeenCalled()
  mocks.post.mockResolvedValue({ bmId: '' })
  expect(await useBookmarkFork().fork('source')).toEqual({ bmId: '' })
  expect(mocks.post).toHaveBeenCalledOnce()
  button.unmount()
})

it('reconciles failed/deleted copies on a fresh detail and permits explicit retry after request failure', async () => {
  const button = mountButton('success')
  await button.setProps({ viewerForkStatus: 'failed' })
  expect(button.get('button').attributes('aria-disabled')).toBe('false')
  mocks.post.mockRejectedValueOnce(new Error('network failure'))
  await button.get('button').trigger('click')
  await flushPromises()
  expect(button.get('button').attributes('aria-disabled')).toBe('false')
  expect(button.get('button').attributes('aria-busy')).toBe('false')
  await button.setProps({ viewerForkStatus: 'success' })
  await button.setProps({ viewerForkStatus: null })
  expect(button.get('button').attributes('aria-disabled')).toBe('false')
  button.unmount()
})

it('shows a normal save on revisit and opens failure feedback for the current attempt', async () => {
  const button = mountButton('failed')
  expect(button.get('button').text()).toBe('bookmark_fork.action')
  expect(button.find('.fork-feedback').exists()).toBe(false)

  mocks.post.mockResolvedValueOnce({ bmId: '' })
  await button.get('button').trigger('click')
  await flushPromises()
  await button.setProps({ viewerForkStatus: 'pending' })
  await button.setProps({ viewerForkStatus: 'failed' })
  expect(button.get('button').text()).toBe('bookmark_fork.retry')
  expect(button.get('.fork-feedback').text()).toContain('bookmark_fork.failed_title')
  button.unmount()
})

it('suppresses actions while the new account detail is unavailable', async () => {
  const button = mountButton()
  await button.setProps({ ready: false, viewerForkStatus: undefined })
  await button.get('button').trigger('click')
  expect(mocks.post).not.toHaveBeenCalled()
  expect(button.get('button').attributes('aria-disabled')).toBe('true')
  button.unmount()
})

it.each(['account', 'session', 'route'])('ignores late acceptance after a %s change', async change => {
  const pending = deferred()
  mocks.post.mockReturnValueOnce(pending.promise)
  const button = mountButton()
  await button.get('button').trigger('click')
  if (change === 'route') await button.setProps({ bookmarkUid: 'another-source' })
  else {
    mocks.user.generation++
    if (change === 'account') mocks.user.userInfo.userId = 2
  }
  pending.resolve({ bmId: '' })
  await flushPromises()
  expect(button.get('button').attributes('aria-busy')).toBe('false')
  button.unmount()
})

it('coalesces same-source requests while allowing independent resources', async () => {
  const source = ref('source')
  const a = useBookmarkFork(source), b = useBookmarkFork(source)
  const pending = deferred()
  mocks.post.mockReturnValueOnce(pending.promise)
  const result = a.fork('source')
  await b.fork('source')
  expect(mocks.post).toHaveBeenCalledOnce()
  expect(b.pending.value).toBe(true)
  await b.fork('other')
  expect(mocks.post).toHaveBeenCalledTimes(2)
  pending.resolve(null)
  await result
  expect(b.pending.value).toBe(false)
})

it('resumes only the explicit admission attempt and consumes it once', async () => {
  const attribution = { source_screen: 'detail', presentation: 'modal', trigger_element_id: 'snapshot_save_button', source_bookmark_id: sourceUuid } as const
  const signal = new AbortController().signal
  const { redirect } = startSnapshotSave(sourceUuid)
  mocks.post.mockResolvedValueOnce({ bmId: '', fork_receipt: 'queued_generic' })
  await finishSnapshotSave(redirect, undefined, 'test-session', signal)
  expect(mocks.post).not.toHaveBeenCalled()
  expect(await finishSnapshotSave(redirect, attribution, 'test-session', signal)).toBe(location.href)
  expect(consumeSnapshotSaveFeedback(sourceUuid, 'test-session')).toEqual({ receiptQueued: true })
  expect(consumeSnapshotSaveFeedback(sourceUuid, 'test-session')).toBeNull()
  expect(mocks.post).toHaveBeenCalledWith(expect.objectContaining({ body: { target_url: 'https://reader.test/b/' + sourceUuid, tags: [], snapshot_save: true } }))
  await finishSnapshotSave(redirect, attribution, 'test-session', signal)
  expect(mocks.post).toHaveBeenCalledOnce()
})

it('drops a cancelled attempt and offers retry after an unsuccessful admission', async () => {
  const attribution = { source_screen: 'detail', presentation: 'modal', trigger_element_id: 'snapshot_save_button', source_bookmark_id: sourceUuid } as const
  const signal = new AbortController().signal
  const cancelled = startSnapshotSave(sourceUuid)
  cancelled.onDismiss()
  const expired = await finishSnapshotSave(cancelled.redirect, attribution, 'test-session', signal)
  expect(new URL(expired).searchParams.get('save_failed')).toBe('1')
  expect(mocks.post).not.toHaveBeenCalled()
  const retry = startSnapshotSave(sourceUuid)
  mocks.post.mockRejectedValueOnce(new Error('unavailable'))
  expect(new URL(await finishSnapshotSave(retry.redirect, attribution, 'test-session', signal)).searchParams.get('save_failed')).toBe('1')
})

it('links an email return only to the same live save and consumes it once', async () => {
  const attribution = { source_screen: 'detail', presentation: 'modal', trigger_element_id: 'snapshot_save_button', source_bookmark_id: sourceUuid } as const
  const signal = new AbortController().signal
  const cancelled = startSnapshotSave(sourceUuid)
  bindSnapshotEmail('cancelled', cancelled.redirect, attribution)
  cancelled.onDismiss()
  expect(await finishSnapshotEmail('cancelled', 'test-session', signal)).toBe('/bookmarks')
  const active = startSnapshotSave(sourceUuid)
  bindSnapshotEmail('active', active.redirect, attribution)
  expect(await finishSnapshotEmail('unrelated', 'test-session', signal)).toBe('/bookmarks')
  expect(mocks.post).not.toHaveBeenCalled()
  mocks.post.mockResolvedValueOnce({ bmId: '', fork_receipt: 'queued_generic' })
  expect(await finishSnapshotEmail('active', 'test-session', signal)).toBe('https://reader.test/b/' + sourceUuid)
  expect(await finishSnapshotEmail('active', 'test-session', signal)).toBe('/bookmarks')
  expect(mocks.post).toHaveBeenCalledOnce()
})
