import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { PendingCollection } from '../src/entrypoints/background/pendingCollection'

const page = { tabId: 12, url: 'https://example.test/article' }
const openLogin = async () => 24
let stored: Record<string, unknown>
let signedIn: boolean
let tabStatus: 'loading' | 'complete'
const save = vi.fn(async () => {})
const newWorker = () => new PendingCollection(async () => signedIn, save)
const loadedTab = (id: number) => ({ id, url: page.url, status: 'complete' })
const resume = { id: expect.any(String), url: page.url }

beforeEach(() => {
  stored = {}
  signedIn = false
  tabStatus = 'complete'
  save.mockClear()
  vi.useFakeTimers()
  vi.stubGlobal('browser', {
    tabs: { get: async (id: number) => ({ id, url: page.url, status: tabStatus }) },
    storage: { session: {
      get: async () => stored,
      set: async (values: Record<string, unknown>) => Object.assign(stored, values),
      remove: async (key: string) => { delete stored[key] }
    } }
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('pending page collection', () => {
  test('a worker restart and duplicate session events still resume the save only once', async () => {
    await newWorker().openSignIn(page, openLogin)
    const worker = newWorker()
    await worker.resume()
    expect(save).not.toHaveBeenCalled()
    signedIn = true
    await Promise.all([worker.resume(), worker.resume()])
    expect(save).toHaveBeenCalledExactlyOnceWith(loadedTab(page.tabId), resume, 24)
  })

  test('the latest collection replaces the previous one and survives reloading the same URL', async () => {
    const worker = newWorker()
    const nextPage = { ...page, tabId: 13 }
    await worker.openSignIn(page, openLogin)
    await worker.openSignIn(nextPage, openLogin)
    await worker.pageChanged(nextPage.tabId, nextPage.url)
    signedIn = true
    await worker.resume()
    expect(save).toHaveBeenCalledExactlyOnceWith(loadedTab(nextPage.tabId), resume, 24)
  })

  test('waits for the original tab to finish reloading after sign-in', async () => {
    const worker = newWorker()
    await worker.openSignIn(page, openLogin)
    tabStatus = 'loading'
    signedIn = true
    await worker.resume()
    expect(save).not.toHaveBeenCalled()
    tabStatus = 'complete'
    await worker.resume(13)
    expect(save).not.toHaveBeenCalled()
    await worker.resume(page.tabId)
    expect(save).toHaveBeenCalledExactlyOnceWith(loadedTab(page.tabId), resume, 24)
  })

  test('a sign-in tab closing after the cookie is available does not cancel the save', async () => {
    const worker = newWorker()
    await worker.openSignIn(page, openLogin)
    signedIn = true
    await worker.tabClosed(24)
    await worker.resume()
    expect(save).toHaveBeenCalledExactlyOnceWith(loadedTab(page.tabId), resume, 24)
  })

  test.each([
    ['original tab closed', (worker: PendingCollection) => worker.tabClosed(page.tabId)],
    ['original page left', (worker: PendingCollection) => worker.pageChanged(page.tabId, 'https://example.test/other')],
    ['sign-in abandoned', (worker: PendingCollection) => worker.tabClosed(24)],
    ['ten minutes elapsed', () => vi.advanceTimersByTimeAsync(10 * 60 * 1000)]
  ])('discards the pending page when %s', async (_reason, discard) => {
    const worker = newWorker()
    await worker.openSignIn(page, openLogin)
    await discard(worker)
    signedIn = true
    await worker.resume()
    expect(save).not.toHaveBeenCalled()
  })
})
