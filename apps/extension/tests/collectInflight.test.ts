import { readFileSync } from 'node:fs'
import { transformWithEsbuild } from 'vite'
import { expect, it, vi } from 'vitest'

it('guards Collect programmatic/reopen submissions until the request settles', async () => {
  const source = readFileSync(new URL('../src/components/Collect.vue', import.meta.url), 'utf8')
  const body = source.slice(source.indexOf('let submission:'), source.indexOf('\nconst deleteBookmark'))
  const compiled = await transformWithEsbuild(body, 'collect.ts', { loader: 'ts', target: 'es2022' })
  let resolve!: (value: unknown) => void
  let capture!: (value: unknown) => void
  const getWebSiteInfo = vi.fn(() => new Promise(r => { capture = r }))
  const request = { post: vi.fn(() => new Promise(r => { resolve = r })) }
  const loading = { value: false }
  const hideLoading = () => { loading.value = false }
  const showTips = vi.fn(hideLoading)
  const context = {
    loading, labBlocked: { value: false }, bookmarkId: { value: 0 }, bookmarkExists: { value: false },
    showLoading: () => { loading.value = true }, hideLoading, showTips, request,
    RESTMethodPath: { ADD_BOOKMARK: '/add' }, getWebSiteInfo,
    props: { browser: { runtime: { sendMessage: vi.fn(async () => {}) } } },
    MessageTypeAction: {}, BookmarkActionType: {}, RequestError: class extends Error {},
    window: { location: { href: 'https://example.com' } }, setTimeout: vi.fn(), closePopup: vi.fn(), resumedCollection: false
  }
  const create = new Function(...Object.keys(context), `let keepPopupOpen = false; ${compiled.code}; return { addBookmark, submitBookmark }`)
  const { addBookmark: add, submitBookmark: submit } = create(...Object.values(context))
  const first = add()
  // Even if presentation loading is reset, the request guard remains authoritative.
  loading.value = false
  await add()
  const toolbar = submit()
  expect(getWebSiteInfo).toHaveBeenCalledOnce()
  expect(request.post).not.toHaveBeenCalled()
  capture({ target_url: 'https://example.com' })
  await Promise.resolve()
  await add()
  expect(request.post).toHaveBeenCalledOnce()
  resolve({ bmId: 3 }); await first
  await expect(toolbar).resolves.toEqual({ bmId: 3 })
  expect(showTips).toHaveBeenCalledWith({ kind: 'message', key: 'collection_successful' })
  getWebSiteInfo.mockRejectedValueOnce(new Error('capture failed'))
  await add()
  expect(request.post).toHaveBeenCalledOnce()
  const next = add()
  capture({ target_url: 'https://example.com' })
  await Promise.resolve()
  expect(request.post).toHaveBeenCalledTimes(2)
  resolve({ bmId: 3 }); await next
})

it('guards SidePanel capture and permits a retry after failure', async () => {
  const source = readFileSync(new URL('../src/components/SidePanel.vue', import.meta.url), 'utf8')
  const body = source.slice(source.indexOf('let addBookmarkInFlight:'), source.indexOf('</script>'))
  const compiled = await transformWithEsbuild(body, 'side-panel.ts', { loader: 'ts', target: 'es2022' })
  let capture!: (value: unknown) => void
  const getWebSiteInfo = vi.fn(() => new Promise(r => { capture = r })).mockRejectedValueOnce(new Error('capture failed'))
  const request = { post: vi.fn(async () => ({ bmId: 3 })) }
  const context = {
    getWebSiteInfo, request, RESTMethodPath: { ADD_BOOKMARK: '/add' }, RequestError: class extends Error {},
    hasBookmarkReference: { value: false }, isLoading: { value: false }, bookmarkUid: {}, bookmarkUrl: {}, bookmarkBriefInfo: {},
    isCollected: {}, setBridgeBookmarkUid: vi.fn(), waitForAddedBookmark: async () => ({ bookmarkUid: 'saved' })
  }
  const add = new Function(...Object.keys(context), `${compiled.code}; return addBookmark`)(...Object.values(context))
  await expect(add()).rejects.toThrow('capture failed')
  const submissions = [add(), add()]
  expect(getWebSiteInfo).toHaveBeenCalledTimes(2)
  expect(request.post).not.toHaveBeenCalled()
  capture({ target_url: 'https://example.com' })
  await expect(Promise.all(submissions)).resolves.toEqual([true, true])
  expect(request.post).toHaveBeenCalledOnce()
})
