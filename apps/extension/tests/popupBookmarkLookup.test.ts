import { readFileSync } from 'node:fs'
import { transformWithOxc } from 'vite'
import { beforeAll, expect, it, vi } from 'vitest'

let createLookup: (browser: unknown, bookmark: { value: { state: string } }, activeSource: () => Promise<unknown>) => (options?: { interactive?: boolean }) => Promise<void>

beforeAll(async () => {
  const source = readFileSync(new URL('../src/entrypoints/popup/ActionPopup.vue', import.meta.url), 'utf8')
  const lookup = source.slice(source.indexOf('async function refreshBookmark('), source.indexOf('\nfunction showSnapshot'))
  const compiled = await transformWithOxc(lookup, 'popup-bookmark.ts')
  createLookup = new Function('browser', 'bookmark', 'activeSource', `
    const disposed = false, working = { value: false }, feedbackTimer = undefined
    let bookmarkRead = 0, runningLookup = 0, lookupQueued = false
    ${compiled.code}
    return refreshBookmark
  `) as typeof createLookup
})

it.each([
  ['a failed response', async () => ({ ok: false })],
  ['a response without a bookmark state', async () => ({ ok: true })],
  ['no response', async () => undefined],
  ['a rejected request', async () => { throw new Error('Bridge unavailable') }]
])('lets the user retry after %s', async (_case, sendMessage) => {
  const bookmark = { value: { state: 'checking' } }
  const tab = { tabId: 1, url: 'https://reader.test/b/reader' }
  const request = vi.fn<() => Promise<unknown>>()
    .mockImplementationOnce(sendMessage)
    .mockResolvedValueOnce({ ok: true, bookmark: { state: 'current-reader' } })
  const lookup = createLookup({ runtime: { sendMessage: request } }, bookmark, async () => tab)

  await lookup()
  expect(bookmark.value).toEqual({ state: 'lookup-failed' })
  await lookup({ interactive: true })
  expect(bookmark.value).toEqual({ state: 'current-reader' })
  expect(request).toHaveBeenLastCalledWith({ target: 'action-popup', method: 'bookmark-state', interactive: true, ...tab })
})

it('leaves checking when the source tab is unavailable', async () => {
  const bookmark = { value: { state: 'checking' } }
  const sendMessage = vi.fn()
  const lookup = createLookup({ runtime: { sendMessage } }, bookmark, async () => undefined)

  await lookup()

  expect(bookmark.value).toEqual({ state: 'lookup-failed' })
  expect(sendMessage).not.toHaveBeenCalled()
})
