import { computed, type MaybeRef, reactive, ref } from 'vue'

import SnapshotForkButton from '~/components/Snapshot/SnapshotForkButton.vue'

import { bindSnapshotEmail, consumeSnapshotSaveFeedback, finishSnapshotEmail, finishSnapshotSave, startSnapshotSave } from '~/utils/bookmarkFork'

import { mockNuxtImport, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises, mount } from '@vue/test-utils'
import { useBookmarkFork } from '~/composables/bookmark/useBookmarkFork'
import type { LocalForkCopy } from '~/composables/bookmark/useLocalForkCopy'
import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ post: vi.fn(), login: vi.fn(), toast: vi.fn(), user: null as any }))
type CopySlot = { value: LocalForkCopy | null }
const local = vi.hoisted(() => ({ copies: new Map<string, CopySlot>(), following: true as boolean, slot: null as unknown as (uid: string) => CopySlot }))
const server = vi.hoisted(() => ({ fetch: vi.fn() }))
registerEndpoint('/api/content/source', (event: { path?: string; node?: { req?: { url?: string } } }) => server.fetch(event.path ?? event.node?.req?.url))
vi.mock('~/composables/bookmark/useLocalForkCopy', async () => {
  const { computed, ref, toValue } = await import('vue')
  // Rows arrive later than the first read, as PowerSync results do; each copy UUID keeps one reactive slot.
  local.slot = uid => {
    if (!local.copies.has(uid)) local.copies.set(uid, ref(null))
    return local.copies.get(uid)!
  }
  return {
    useLocalForkCopy: (uid: MaybeRef<string | null>) => ({
      copy: computed(() => local.slot(toValue(uid) ?? '').value),
      following: ref(local.following)
    })
  }
})
const setCopy = async (uid: string, row: { status: string; updatedAt: string; receipt?: string | null } | null) => {
  local.slot(uid).value = row && { receipt: null, ...row }
  await flushPromises()
}
vi.mock('~/stores/user', () => ({ useUserStore: () => mocks.user }))
vi.mock('~/composables/useAccountContext', () => ({ useAccountContext: () => ({ sync: () => {}, context: computed(() => ({ generation: mocks.user.generation })), token: ref('test-session') }) }))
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
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))

beforeEach(() => {
  vi.clearAllMocks()
  cookies.clear()
  useRuntimeConfig().public.PUBLIC_BASE_URL = 'https://reader.test'
  mocks.user = reactive({ isLogin: true, userInfo: { userId: 1 }, generation: 0 })
  local.copies.clear()
  local.following = true
  server.fetch.mockReset()
  server.fetch.mockResolvedValue({ metadata: { viewer_fork_status: 'pending', has_fork: false, fork: null } })
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
})
const sourceUuid = '00000000-0000-4000-8000-000000000001'
const deferred = () => { let resolve!: (value: any) => void; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const mountButton = (status: 'pending' | 'success' | 'failed' | null = null, source = 'source', viewerForkUid?: string) => mount(SnapshotForkButton, {
  props: { bookmarkUid: source, viewerForkStatus: status, viewerForkUid },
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

it('follows the admitted copy through local sync and shows the receipt for this source', async () => {
  const a = mountButton(), b = mountButton()
  const pending = deferred()
  mocks.post.mockReturnValueOnce(pending.promise)
  await a.get('button').trigger('click')
  await b.get('button').trigger('click')
  expect(mocks.post).toHaveBeenCalledOnce()
  expect(mocks.post.mock.calls[0][0]).toMatchObject({ url: '/v1/bookmark/add_url', body: { target_url: 'https://reader.test/b/source', tags: [], snapshot_save: true } })
  expect(b.get('button').attributes('aria-disabled')).toBe('true')
  pending.resolve({ bmId: '', bookmark_uid: 'copy' })
  await flushPromises()
  expect(a.get('button').text()).toBe('bookmark_fork.submitting')
  expect(a.get('button').attributes('aria-busy')).toBe('true')
  expect(b.get('button').attributes('aria-disabled')).toBe('true')

  await setCopy('copy', { status: 'parseing', updatedAt: '1' })
  expect(a.get('button').attributes('aria-busy')).toBe('true')
  await setCopy('copy', { status: 'success', updatedAt: '2' })
  expect(a.get('button').attributes('aria-busy')).toBe('false')
  expect(a.get('.fork-feedback').text()).toContain('bookmark_fork.saved_copy')
  expect(a.text()).not.toContain('bookmark_fork.email_sent')
  await setCopy('copy', { status: 'success', updatedAt: '2', receipt: 'another-source' })
  expect(a.text()).not.toContain('bookmark_fork.email_sent')
  await setCopy('copy', { status: 'success', updatedAt: '2', receipt: 'source' })
  expect(a.text()).toContain('bookmark_fork.email_sent')
  a.unmount(); b.unmount()
})

it('ignores a reused copy until its state changes after the click', async () => {
  await setCopy('copy', { status: 'failed', updatedAt: '1' })
  const button = mountButton('failed', 'source', 'copy')
  expect(button.get('button').text()).toBe('bookmark_fork.action')
  mocks.post.mockResolvedValueOnce({ bmId: '', bookmark_uid: 'copy' })
  await button.get('button').trigger('click')
  await flushPromises()
  expect(button.get('button').attributes('aria-busy')).toBe('true')
  expect(button.find('.fork-feedback.is-error').exists()).toBe(false)
  await setCopy('copy', { status: 'parseing', updatedAt: '2' })
  await setCopy('copy', { status: 'failed', updatedAt: '2' })
  expect(button.get('button').text()).toBe('bookmark_fork.retry')
  expect(button.get('.fork-feedback').text()).toContain('bookmark_fork.failed_title')
  button.unmount()
})

it('reads the server status when local sync cannot follow the copy', async () => {
  vi.useFakeTimers()
  try {
    local.following = false
    const button = mountButton()
    mocks.post.mockResolvedValueOnce({ bmId: '', bookmark_uid: 'copy' })
    await button.get('button').trigger('click')
    await flushPromises()
    expect(button.get('button').attributes('aria-busy')).toBe('true')
    await vi.advanceTimersByTimeAsync(10)
    await flushPromises()
    expect(server.fetch).toHaveBeenCalledWith(expect.stringContaining('/api/content/source?meta=1'))

    server.fetch.mockResolvedValue({ metadata: { viewer_fork_status: 'success', viewer_fork_uid: 'copy', has_fork: false, fork: null } })
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    expect(button.get('button').attributes('aria-busy')).toBe('false')
    expect(button.get('.fork-feedback').text()).toContain('bookmark_fork.saved_copy')
    expect(button.text()).not.toContain('bookmark_fork.email_sent')

    server.fetch.mockResolvedValue({ metadata: { viewer_fork_status: 'success', viewer_fork_receipt: 'sent', has_fork: false, fork: null } })
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()
    expect(button.text()).toContain('bookmark_fork.email_sent')
    const reads = server.fetch.mock.calls.length
    await vi.advanceTimersByTimeAsync(120_000)
    expect(server.fetch).toHaveBeenCalledTimes(reads)
    button.unmount()
  } finally {
    vi.useRealTimers()
  }
})

it('reports a failed copy from the server fallback instead of confirming admission', async () => {
  vi.useFakeTimers()
  try {
    local.following = false
    const button = mountButton()
    mocks.post.mockResolvedValueOnce({ bmId: '', bookmark_uid: 'copy' })
    await button.get('button').trigger('click')
    await flushPromises()
    server.fetch.mockResolvedValue({ metadata: { viewer_fork_status: 'failed', viewer_fork_uid: 'copy', has_fork: false, fork: null } })
    await vi.advanceTimersByTimeAsync(10)
    await flushPromises()
    await flushPromises()
    expect(button.get('button').text()).toBe('bookmark_fork.retry')
    expect(button.find('.fork-feedback').text()).toContain('bookmark_fork.failed_title')
    button.unmount()
  } finally {
    vi.useRealTimers()
  }
})

it('stops server reads in the background and reads again on return', async () => {
  vi.useFakeTimers()
  const hidden = ref<DocumentVisibilityState>('visible')
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => hidden.value)
  try {
    local.following = false
    const button = mountButton()
    mocks.post.mockResolvedValueOnce({ bmId: '', bookmark_uid: 'copy' })
    await button.get('button').trigger('click')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(10)
    await flushPromises()
    hidden.value = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(10)
    await flushPromises()
    const reads = server.fetch.mock.calls.length
    await vi.advanceTimersByTimeAsync(60_000)
    expect(server.fetch).toHaveBeenCalledTimes(reads)
    hidden.value = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(10)
    await flushPromises()
    expect(server.fetch.mock.calls.length).toBeGreaterThan(reads)
    button.unmount()
  } finally {
    vi.useRealTimers()
  }
})

it('does not read the server while local sync follows the copy', async () => {
  vi.useFakeTimers()
  try {
    const button = mountButton()
    mocks.post.mockResolvedValueOnce({ bmId: '', bookmark_uid: 'copy' })
    await button.get('button').trigger('click')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(server.fetch).not.toHaveBeenCalled()
    button.unmount()
  } finally {
    vi.useRealTimers()
  }
})

it('continues a save admitted during sign-in from its copy row', async () => {
  const { tokenFingerprint } = await import('~/utils/accountContext')
  cookies.set('slax_save_feedback_source', `${tokenFingerprint('test-session')}:copy`)
  await setCopy('copy', { status: 'parseing', updatedAt: '1' })
  const button = mountButton(null)
  await flushPromises()
  expect(button.get('button').attributes('aria-busy')).toBe('true')
  await setCopy('copy', { status: 'success', updatedAt: '2' })
  expect(button.get('.fork-feedback').text()).toContain('bookmark_fork.saved_copy')
  expect(cookies.has('slax_save_feedback_source')).toBe(false)
  button.unmount()
})

it.each(['pending', 'success'] as const)('uses persisted %s from page detail and supports deliberate URL refresh', async status => {
  const button = mountButton(status)
  expect(button.get('button').attributes('aria-disabled')).toBe('true')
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

it('shows a normal save on revisit without earlier failure feedback', async () => {
  const button = mountButton('failed')
  expect(button.get('button').text()).toBe('bookmark_fork.action')
  expect(button.find('.fork-feedback').exists()).toBe(false)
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
  mocks.post.mockResolvedValueOnce({ bmId: 'one' })
  await finishSnapshotSave(redirect, undefined, 'test-session', signal)
  expect(mocks.post).not.toHaveBeenCalled()
  expect(await finishSnapshotSave(redirect, attribution, 'test-session', signal)).toBe(location.href)
  expect(consumeSnapshotSaveFeedback(sourceUuid, 'test-session')).toBe('')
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
  mocks.post.mockResolvedValueOnce({ bmId: 'one' })
  expect(await finishSnapshotEmail('active', 'test-session', signal)).toBe('https://reader.test/b/' + sourceUuid)
  expect(await finishSnapshotEmail('active', 'test-session', signal)).toBe('/bookmarks')
  expect(mocks.post).toHaveBeenCalledOnce()
})
