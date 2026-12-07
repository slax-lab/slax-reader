import type { CollectionResume } from '@/config/message'

const STORAGE_KEY = 'pending-page-collection'
const LIFETIME_MS = 10 * 60 * 1000

type CollectionPage = { tabId: number; url: string }
type PendingPage = CollectionPage & { id: string; loginTabId: number; expiresAt: number }

export class PendingCollection {
  private queue = Promise.resolve()

  constructor(
    private readonly hasSession: () => Promise<boolean>,
    private readonly collect: (tab: Browser.tabs.Tab, resume: CollectionResume, loginTabId: number) => Promise<void>
  ) {}

  openSignIn(page: CollectionPage, openLogin: () => Promise<number | undefined>): Promise<void> {
    return this.enqueue(async () => {
      const loginTabId = await openLogin()
      if (loginTabId === undefined) return
      const pending: PendingPage = { ...page, id: crypto.randomUUID(), loginTabId, expiresAt: Date.now() + LIFETIME_MS }
      await browser.storage.session.set({ [STORAGE_KEY]: pending })
    })
  }

  resume(tabId?: number): Promise<void> {
    return this.enqueue(async () => {
      const pending = await this.read()
      if (pending && (tabId === undefined || pending.tabId === tabId) && (await this.hasSession())) await this.consume(pending)
    })
  }

  pageChanged(tabId: number, url: string): Promise<void> {
    return this.enqueue(async () => {
      const pending = await this.read()
      if (pending?.tabId === tabId && pending.url !== url) await browser.storage.session.remove(STORAGE_KEY)
    })
  }

  tabClosed(tabId: number): Promise<void> {
    return this.enqueue(async () => {
      const pending = await this.read()
      if (pending?.tabId === tabId) {
        await browser.storage.session.remove(STORAGE_KEY)
      } else if (pending?.loginTabId === tabId) {
        if (await this.hasSession()) await this.consume(pending)
        else await browser.storage.session.remove(STORAGE_KEY)
      }
    })
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const result = this.queue.then(task)
    this.queue = result.catch(() => {})
    return result
  }

  private async read(): Promise<PendingPage | undefined> {
    const pending = (await browser.storage.session.get(STORAGE_KEY))[STORAGE_KEY] as PendingPage | undefined
    if (pending && pending.expiresAt <= Date.now()) {
      await browser.storage.session.remove(STORAGE_KEY)
      return
    }
    return pending
  }

  private async consume({ tabId, id, url, loginTabId }: PendingPage): Promise<void> {
    const tab = await browser.tabs.get(tabId).catch(() => undefined)
    if (tab?.status === 'loading' && (tab.url === url || tab.pendingUrl === url)) return
    await browser.storage.session.remove(STORAGE_KEY)
    if (tab?.url === url) await this.collect(tab, { id, url }, loginTabId)
  }
}
