import { ACTION_POPUP_NOTIFICATIONS_KEY, type ActionPopupBookmark, PDF_OPERATIONS_KEY } from '@/config/message'

import { afterEach, expect, it, vi } from 'vitest'
import type { Ref } from 'vue'

const lifecycle = vi.hoisted(() => ({ mount: undefined as (() => Promise<void>) | undefined }))
vi.mock('vue', async importOriginal => ({
  ...await importOriginal<typeof import('vue')>(),
  onMounted: (callback: () => Promise<void>) => { lifecycle.mount = callback },
  onUnmounted: vi.fn(),
  useSSRContext: () => ({ modules: new Set() })
}))
vi.mock('@/utils/localeClient', () => ({ initializeLocaleClient: () => ({ dispose: vi.fn() }) }))
vi.mock('@/utils/locale', () => ({ $t: (key: string) => key, getExtensionLocale: () => 'en' }))

import ActionPopup from '../src/entrypoints/popup/ActionPopup.vue'

const accountKey = 'test-account'
const tab = { id: 7, url: 'https://site.test/article', title: 'Article' }
type State = ActionPopupBookmark | { state: 'checking' | 'lookup-failed' }
type Bindings = { visible: Ref<boolean>; bookmark: Ref<State>; onPrimaryAction: () => void }

async function open(known?: ActionPopupBookmark, storedAccount?: string, urls = [tab.url]) {
  let onChange: ((changes: object, area: string) => void) | undefined
  const lookups: { interactive: boolean; answer: (response: unknown) => Promise<void> }[] = []
  const sendMessage = vi.fn((message: { method: string; interactive?: boolean; passive?: boolean }) => {
    if (message.passive) return Promise.resolve({ ok: true, accountKey: storedAccount })
    if (message.method === 'open') return Promise.resolve({ ok: true, accountKey, bookmark: known })
    if (message.method === 'bookmark-state') {
      return new Promise(resolve => lookups.push({
        interactive: !!message.interactive,
        answer: async response => {
          resolve(response)
          await new Promise(done => setTimeout(done))
        }
      }))
    }
    return new Promise(() => {})
  })
  vi.stubGlobal('window', { close: vi.fn() })
  vi.stubGlobal('browser', {
    runtime: { sendMessage },
    storage: {
      onChanged: { addListener: (listener: typeof onChange) => { onChange = listener }, removeListener: vi.fn() },
      session: { get: async () => storedAccount ? { [ACTION_POPUP_NOTIFICATIONS_KEY]: { accountKey: storedAccount, revision: 1, result: { state: 'ready', items: [] } } } : {} }
    },
    tabs: { query: async () => [{ ...tab, url: urls.length > 1 ? urls.shift() : urls[0] }] }
  })
  const popup = (ActionPopup as unknown as { setup: (props: object, context: { expose: () => void }) => Bindings }).setup({}, { expose() {} })
  await lifecycle.mount!()
  await vi.waitFor(() => expect(lookups).toHaveLength(1))
  let revision = 0
  return {
    popup, lookups, sendMessage,
    refreshReminders: (account = accountKey) => onChange?.({ [ACTION_POPUP_NOTIFICATIONS_KEY]: { newValue: { accountKey: account, revision: ++revision, result: { state: 'ready', items: [] } } } }, 'session'),
    changePdf: () => onChange?.({ [PDF_OPERATIONS_KEY]: { newValue: [] } }, 'session')
  }
}

afterEach(() => { vi.unstubAllGlobals() })

const answer = (bookmark: ActionPopupBookmark) => ({ ok: true, bookmark })

it('keeps a running lookup when reminders refresh and checks once more', async () => {
  const { popup, lookups, refreshReminders } = await open()
  refreshReminders()
  refreshReminders()
  expect(lookups).toHaveLength(1)

  await lookups[0].answer(answer({ state: 'unsaved' }))
  expect(popup.bookmark.value).toEqual({ state: 'unsaved' })
  expect(lookups).toHaveLength(2)

  await lookups[1].answer(answer({ state: 'readable', id: 'saved-elsewhere' }))
  expect(popup.bookmark.value).toEqual({ state: 'readable', id: 'saved-elsewhere' })
  expect(lookups).toHaveLength(2)
})

it('waits for the queued check before it offers a retry', async () => {
  const { popup, lookups, refreshReminders } = await open()
  refreshReminders()
  await lookups[0].answer({ ok: false })
  expect(popup.bookmark.value).toEqual({ state: 'checking' })
  await lookups[1].answer({ ok: false })
  expect(popup.bookmark.value).toEqual({ state: 'lookup-failed' })

  popup.onPrimaryAction()
  await vi.waitFor(() => expect(lookups).toHaveLength(3))
  expect(lookups[2].interactive).toBe(true)
})

it('drops a running lookup after a save starts', async () => {
  const { popup, lookups, refreshReminders } = await open({ state: 'unsaved' })
  refreshReminders()
  popup.onPrimaryAction()
  expect(popup.bookmark.value).toEqual({ state: 'saving' })
  await lookups[0].answer(answer({ state: 'unsaved' }))
  expect(popup.bookmark.value).toEqual({ state: 'saving' })
  expect(lookups).toHaveLength(1)
})

it('drops a running lookup after the account changes', async () => {
  const { popup, lookups, refreshReminders } = await open({ state: 'readable', id: 'first-account' })
  refreshReminders('other-account')
  expect(popup.bookmark.value).toEqual({ state: 'checking' })
  await lookups[0].answer(answer({ state: 'readable', id: 'first-account' }))
  expect(popup.bookmark.value).toEqual({ state: 'checking' })
})

it('replaces a running lookup when PDF progress changes', async () => {
  const { popup, lookups, changePdf } = await open()
  changePdf()
  await vi.waitFor(() => expect(lookups).toHaveLength(2))
  await lookups[1].answer(answer({ state: 'pdf', stage: 'reading', operation: 'pdf' }))
  await lookups[0].answer(answer({ state: 'unsaved' }))
  expect(popup.bookmark.value).toMatchObject({ state: 'pdf', stage: 'reading' })
})

it('shows a known state before the lookup completes, then confirms it', async () => {
  const { popup, lookups, sendMessage } = await open({ state: 'unsaved' })
  expect(sendMessage).toHaveBeenNthCalledWith(1, { target: 'action-popup', method: 'open', tabId: tab.id, url: tab.url })
  expect(popup.visible.value).toBe(true)
  expect(popup.bookmark.value).toEqual({ state: 'unsaved' })
  await lookups[0].answer(answer({ state: 'readable', id: 'saved-elsewhere' }))
  expect(popup.bookmark.value).toEqual({ state: 'readable', id: 'saved-elsewhere' })
})

it.each([['failed', { ok: false }], ['inconclusive', { ok: true }]])('keeps a known state after a %s check', async (_case, response) => {
  const { popup, lookups } = await open({ state: 'unsaved' })
  await lookups[0].answer(response)
  expect(popup.bookmark.value).toEqual({ state: 'unsaved' })
})

it('shows the loading state when no state is known', async () => {
  const { popup } = await open()
  expect(popup.visible.value).toBe(true)
  expect(popup.bookmark.value).toEqual({ state: 'checking' })
})

it('discards the state and lookup of the previous account when the account changes during opening', async () => {
  const { popup, lookups } = await open({ state: 'readable', id: 'first-account' }, 'other-account')
  await vi.waitFor(() => expect(lookups).toHaveLength(2))
  expect(popup.bookmark.value).toEqual({ state: 'checking' })
  await lookups[0].answer(answer({ state: 'readable', id: 'first-account' }))
  expect(popup.bookmark.value).toEqual({ state: 'checking' })
  await lookups[1].answer(answer({ state: 'unsaved' }))
  expect(popup.bookmark.value).toEqual({ state: 'unsaved' })
})

it('does not use a known state when the page navigates during opening', async () => {
  const next = 'https://site.test/next'
  const { popup, sendMessage } = await open({ state: 'readable', id: 'first-page' }, undefined, [tab.url, next])
  expect(popup.bookmark.value).toEqual({ state: 'checking' })
  expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ method: 'bookmark-state', url: next }))
})
