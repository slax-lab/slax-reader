// @vitest-environment happy-dom
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ reload: vi.fn(), beforeEach: vi.fn(), onError: vi.fn() }))

mockNuxtImport('reloadNuxtApp', () => state.reload)
mockNuxtImport('useRuntimeConfig', () => () => ({ app: { baseURL: '/reader/' } }))
mockNuxtImport('useRouter', () => () => ({ beforeEach: state.beforeEach, onError: state.onError }))

const start = async () => {
  const plugin = (await import('~~/app/plugins/route-chunk-recovery.client')).default
  const hook = vi.fn()
  await plugin.setup!({ hook } as never)
  expect(hook).toHaveBeenCalledWith('app:chunkError', expect.any(Function))
  const chunkError = hook.mock.calls.find(([name]) => name === 'app:chunkError')![1]
  return { chunkError, navigate: state.beforeEach.mock.calls[0][0], fail: state.onError.mock.calls[0][0] }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('route chunk recovery', () => {
  it('recovers at the requested destination only when the current navigation fails on that chunk', async () => {
    const { chunkError, navigate, fail } = await start()
    const error = new Error('Failed to fetch dynamically imported module')
    navigate()
    chunkError({ error })
    expect(state.reload).not.toHaveBeenCalled()
    fail(error, { fullPath: '/bookmarks?tab=all#item' })
    expect(state.reload).toHaveBeenCalledExactlyOnceWith({ path: '/reader/bookmarks?tab=all#item', persistState: true })
  })

  it('ignores unrelated errors and chunk failures from a previous navigation', async () => {
    const { chunkError, navigate, fail } = await start()
    const error = new Error('Chunk failed')
    navigate()
    chunkError({ error })
    fail(new Error('Guard rejected'), { fullPath: '/bookmarks' })
    navigate()
    fail(error, { fullPath: '/user' })
    expect(state.reload).not.toHaveBeenCalled()
  })
})
