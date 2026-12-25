import type { ActionPopupBookmark, BookmarkLookupResult } from '@/config/message'

import { readerBookmarkUuid } from '@slax-reader/contracts'

/** A state that the local-first bridge confirmed, valid only for this exact URL and account. */
type KnownBookmark = { url: string; account: string; bookmark: ActionPopupBookmark }

const storageKey = (tabId: number) => `slax:action-popup-bookmark:${tabId}`

/** Returns undefined when the bridge could not confirm the state. */
export function bookmarkFromLookup(url: string, { bridgeReady, bookmark }: BookmarkLookupResult): ActionPopupBookmark | undefined {
  if (!bookmark) return bridgeReady ? { state: 'unsaved' } : undefined
  const { readable, status, uuid } = bookmark
  if (!(readable ?? (status === 'success'))) return { state: status === 'failed' ? 'unsaved' : 'saved' }
  const currentReader = readerBookmarkUuid(url, [process.env.PUBLIC_BASE_URL, process.env.SHARE_BASE_URL])
  return currentReader === uuid.toLowerCase() ? { state: 'current-reader' } : { state: 'readable', id: uuid }
}

export async function rememberBookmark(tabId: number, known: KnownBookmark): Promise<void> {
  await browser.storage.session.set({ [storageKey(tabId)]: known })
}

export async function readKnownBookmark(tabId: number, url: string, account: string): Promise<ActionPopupBookmark | undefined> {
  const key = storageKey(tabId)
  const known = (await browser.storage.session.get(key))[key] as KnownBookmark | undefined
  return known?.url === url && known.account === account ? known.bookmark : undefined
}

export async function forgetBookmark(tabId: number): Promise<void> {
  await browser.storage.session.remove(storageKey(tabId))
}
