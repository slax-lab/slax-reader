import { type ActionPopupSubmission, type CollectionResume, type PdfFailure, MessageTypeAction } from '@/config/message'

import { $t } from '@/utils/locale'
import type { ScriptPublicPath } from 'wxt/utils/inject-script'

type AuthSession = { checkLogin: () => Promise<boolean> }
type CollectAuthSession = { checkLogin: (tab: Browser.tabs.Tab) => Promise<boolean> }
const CONTENT_SCRIPT_READY_TABS = 'content-script-ready-tabs'
const TOOLBAR_TAB_BOOKMARKS = 'slax:toolbar-tab-bookmarks'

async function renderToolbarIcon(size: number, path: string, saved: boolean, unread: boolean): Promise<ImageData> {
  const canvas = new OffscreenCanvas(size, size)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Toolbar icon canvas is unavailable')

  const response = await fetch(new URL(path, browser.runtime.getURL('/')))
  const icon = await createImageBitmap(await response.blob())
  context.drawImage(icon, 0, 0, size, size)
  icon.close()

  if (saved) {
    context.beginPath()
    context.moveTo(size * 0.67, size * 0.78)
    context.lineTo(size * 0.76, size * 0.88)
    context.lineTo(size * 0.91, size * 0.69)
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.strokeStyle = '#FAF8F2'
    context.lineWidth = size * 0.16
    context.stroke()
    context.strokeStyle = '#9A5233'
    context.lineWidth = size * 0.078
    context.stroke()
  }
  if (unread) {
    context.beginPath()
    context.arc(size * 0.82, size * 0.18, size * 0.145, 0, 2 * Math.PI)
    context.fillStyle = '#F57F59'
    context.fill()
    context.strokeStyle = '#71351f'
    context.lineWidth = size * 0.028
    context.stroke()
  }
  return context.getImageData(0, 0, size, size)
}

export const logTabMessageError = (message: string, error: unknown) => {
  console.error(message, error)
}

export class BrowserService {
  private static toolbarDot: boolean | undefined
  private static toolbarIconWrite = Promise.resolve()
  private static toolbarImages = new Map<string, Record<string, ImageData>>()

  static openTab(url: string): void {
    browser.tabs.create({ url })
  }

  private static queueToolbarIconWrite(update: () => Promise<void>): Promise<void> {
    const next = this.toolbarIconWrite.then(update)
    this.toolbarIconWrite = next.catch(() => undefined)
    return next
  }

  private static async getToolbarTabBookmarks(): Promise<Record<number, boolean>> {
    const stored = (await browser.storage.session.get(TOOLBAR_TAB_BOOKMARKS))[TOOLBAR_TAB_BOOKMARKS] as Record<number, boolean> | undefined
    return stored ?? {}
  }

  private static async getToolbarIcon(saved: boolean, unread: boolean) {
    const path = browser.runtime.getManifest().action!.default_icon as Record<string, string>
    if (!saved && !unread) return { path }
    const key = `${saved}:${unread}`
    let imageData = this.toolbarImages.get(key)
    if (!imageData) {
      imageData = Object.fromEntries(await Promise.all(
        Object.entries(path).map(async ([size, icon]) => [size, await renderToolbarIcon(Number(size), icon, saved, unread)] as const)
      ))
      this.toolbarImages.set(key, imageData)
    }
    return { imageData }
  }

  static setToolbarNotificationDot(visible: boolean): void {
    if (this.toolbarDot === visible) return
    this.toolbarDot = visible
    void this.queueToolbarIconWrite(async () => {
      if (this.toolbarDot !== visible) return
      const tabs = await this.getToolbarTabBookmarks()
      const defaultIcon = await this.getToolbarIcon(false, visible)
      const savedIcon = Object.values(tabs).includes(true) ? await this.getToolbarIcon(true, visible) : defaultIcon
      if (this.toolbarDot !== visible) return
      await browser.action.setIcon(defaultIcon)
      await Promise.allSettled(Object.entries(tabs).map(([tabId, saved]) =>
        browser.action.setIcon({ ...(saved ? savedIcon : defaultIcon), tabId: Number(tabId) })
      ))
    }).catch(error => {
      if (this.toolbarDot === visible) this.toolbarDot = undefined
      console.warn('[popup] Toolbar notification dot could not be updated:', error)
    })
  }

  static setToolbarBookmarkSaved(tabId: number, saved: boolean): Promise<void> {
    return this.queueToolbarIconWrite(async () => {
      const tabs = await this.getToolbarTabBookmarks()
      if (!saved && tabs[tabId] === undefined) return
      const icon = await this.getToolbarIcon(saved, this.toolbarDot === true)
      await browser.action.setIcon({ ...icon, tabId })
      if (tabs[tabId] === saved) return
      // Tab icons override the global icon, including after the saved mark has been cleared.
      tabs[tabId] = saved
      await browser.storage.session.set({ [TOOLBAR_TAB_BOOKMARKS]: tabs })
    })
  }

  static clearToolbarBookmarkChecks(): Promise<void> {
    return this.queueToolbarIconWrite(async () => {
      const tabs = await this.getToolbarTabBookmarks()
      const savedTabs = Object.keys(tabs).map(Number).filter(tabId => tabs[tabId])
      if (!savedTabs.length) return
      const icon = await this.getToolbarIcon(false, this.toolbarDot === true)
      await Promise.allSettled(savedTabs.map(tabId => browser.action.setIcon({ ...icon, tabId })))
      savedTabs.forEach(tabId => { tabs[tabId] = false })
      await browser.storage.session.set({ [TOOLBAR_TAB_BOOKMARKS]: tabs })
    })
  }

  static forgetToolbarTab(tabId: number): Promise<void> {
    return this.queueToolbarIconWrite(async () => {
      const tabs = await this.getToolbarTabBookmarks()
      if (tabs[tabId] === undefined) return
      delete tabs[tabId]
      await browser.storage.session.set({ [TOOLBAR_TAB_BOOKMARKS]: tabs })
    })
  }

  private static menuQueue: Promise<void> = Promise.resolve()

  static registerContextMenus(): Promise<void> {
    return this.updateContextMenuLocale()
  }

  static updateContextMenuLocale(): Promise<void> {
    const menus: Browser.contextMenus.CreateProperties[] = [
      { id: 'collectList', title: $t('slax_collection_list'), contexts: ['action'] },
      { id: 'collect', title: $t('collect_page'), contexts: ['page'] }
    ]

    this.menuQueue = this.menuQueue
      .catch(() => {})
      .then(async () => {
        for (const item of menus) {
          try {
            await browser.contextMenus.update(item.id!, { title: item.title })
          } catch {
            await new Promise<void>((resolve, reject) => {
              browser.contextMenus.create(item, () => {
                const error = browser.runtime.lastError
                if (error) reject(new Error(error.message))
                else resolve()
              })
            })
          }
        }
      })
    return this.menuQueue
  }

  // 推送置顶状态给所有标签页
  static async notifyPinnedStatusUpdate(isOnToolbar: boolean): Promise<void> {
    const message = { action: MessageTypeAction.PinnedStatusUpdate, isOnToolbar }
    const tabs = await browser.tabs.query({ url: ['http://*/*', 'https://*/*'] })

    for (const tab of tabs) {
      if (!tab.id) continue
      try {
        await browser.tabs.sendMessage(tab.id, message)
      } catch {
        // 内置页无 content script，忽略
      }
    }
  }

  // 避免 fork/社区版重复注册
  static watchPinnedStatusChanges(): void {
    // 该 API 仅新版 Chrome 支持
    if (!browser.action.onUserSettingsChanged) return

    browser.action.onUserSettingsChanged.addListener(change => {
      if (change.isOnToolbar === undefined) return
      this.notifyPinnedStatusUpdate(change.isOnToolbar)
    })
  }

  private static readonly readyTabIds = new Set<number>()
  private static readonly contentScriptReadyWaiters = new Map<number, Set<() => void>>()
  private static readyTabsTransition: Promise<void> = Promise.resolve()

  static async resetContentScripts(): Promise<void> {
    this.readyTabIds.clear()
    this.contentScriptReadyWaiters.clear()
    await this.readyTabsTransition
    await browser.storage.session.remove(CONTENT_SCRIPT_READY_TABS)
  }

  private static async injectCollector(tabId: number): Promise<void> {
    const entries = browser.runtime.getManifest().content_scripts ?? []
    const content = entries.find(entry => entry.js?.includes('content-scripts/content.js'))
    if (!content?.js?.length) throw new Error('Collector bundle is missing from the manifest')

    const vendor = entries.find(entry => entry.js?.includes('vendor.js'))
    const css = entries.flatMap(entry => entry.css ?? []).filter(file => file === 'content-scripts/mark.css')
    const target = { tabId, frameIds: [0] }
    if (css.length) await browser.scripting.insertCSS({ target, files: [...new Set(css)] })
    const files = [...(vendor?.js ?? []), ...content.js] as ScriptPublicPath[]
    await browser.scripting.executeScript({ target, files })
  }

  static async activateContentScripts(): Promise<void> {
    const tabs = await browser.tabs.query({ url: ['http://*/*', 'https://*/*'] })
    await Promise.all(tabs.map(async tab => {
      if (tab.id == null || !/^https?:\/\//i.test(tab.url ?? '')) return
      try {
        const response = await browser.tabs.sendMessage(tab.id, { action: MessageTypeAction.ContentScriptReady }, { frameId: 0 }).catch(() => undefined)
        if (response?.ready === true) {
          await this.markContentScriptReady(tab.id)
          return
        }
        await this.injectCollector(tab.id)
      } catch {
        console.warn('[install] collector activation unavailable for tab', tab.id)
      }
    }))
  }

  static markContentScriptReady(tabId: number): Promise<void> {
    this.readyTabIds.add(tabId)
    const waiters = this.contentScriptReadyWaiters.get(tabId)
    this.contentScriptReadyWaiters.delete(tabId)
    waiters?.forEach(resolve => resolve())
    this.readyTabsTransition = this.readyTabsTransition.then(async () => {
      const stored = await browser.storage.session.get(CONTENT_SCRIPT_READY_TABS)
      const readyTabIds = new Set<number>(Array.isArray(stored[CONTENT_SCRIPT_READY_TABS]) ? stored[CONTENT_SCRIPT_READY_TABS] : [])
      readyTabIds.add(tabId)
      await browser.storage.session.set({ [CONTENT_SCRIPT_READY_TABS]: [...readyTabIds] })
    })
    return this.readyTabsTransition
  }

  static clearContentScript(tabId: number): Promise<void> {
    this.readyTabIds.delete(tabId)
    this.readyTabsTransition = this.readyTabsTransition.then(async () => {
      const stored = await browser.storage.session.get(CONTENT_SCRIPT_READY_TABS)
      const readyTabIds = new Set<number>(Array.isArray(stored[CONTENT_SCRIPT_READY_TABS]) ? stored[CONTENT_SCRIPT_READY_TABS] : [])
      readyTabIds.delete(tabId)
      await browser.storage.session.set({ [CONTENT_SCRIPT_READY_TABS]: [...readyTabIds] })
    })
    return this.readyTabsTransition
  }

  private static async isContentScriptReady(tab: Browser.tabs.Tab): Promise<boolean> {
    if (tab.id == null || !tab.url || (!tab.url.startsWith('http://') && !tab.url.startsWith('https://') && !tab.url.startsWith('file:'))) return false
    if (this.readyTabIds.has(tab.id)) return true
    await this.readyTabsTransition
    const stored = await browser.storage.session.get(CONTENT_SCRIPT_READY_TABS)
    const isReady = Array.isArray(stored[CONTENT_SCRIPT_READY_TABS]) && stored[CONTENT_SCRIPT_READY_TABS].includes(tab.id)
    if (isReady) this.readyTabIds.add(tab.id)
    return isReady
  }

  private static async waitForContentScript(tab: Browser.tabs.Tab): Promise<boolean> {
    if (tab.id == null) return false
    if (await this.isContentScriptReady(tab)) return true

    const tabId = tab.id
    let resolveReady: (() => void) | undefined
    const ready = new Promise<boolean>(resolve => {
      resolveReady = () => resolve(true)
      const waiters = this.contentScriptReadyWaiters.get(tabId) ?? new Set<() => void>()
      waiters.add(resolveReady)
      this.contentScriptReadyWaiters.set(tabId, waiters)
    })
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    let active = true
    const cleanup = () => {
      active = false
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      const waiters = this.contentScriptReadyWaiters.get(tabId)
      if (!waiters || !resolveReady) return
      waiters.delete(resolveReady)
      if (!waiters.size) this.contentScriptReadyWaiters.delete(tabId)
    }

    const timeout = new Promise<boolean>(resolve => {
      timeoutId = setTimeout(() => {
        cleanup()
        resolve(false)
      }, 2000)
    })

    if (await this.isContentScriptReady(tab)) {
      cleanup()
      return true
    }

    // A SPA navigation can leave the existing content script alive without another ready event.
    void browser.tabs
      .sendMessage(tabId, { action: MessageTypeAction.ContentScriptReady })
      .then(response => {
        if (active && response?.ready === true) void this.markContentScriptReady(tabId).catch(error => logTabMessageError('[collect] readiness persistence failed:', error))
      })
      .catch(() => {})

    const result = await Promise.race([ready, timeout])
    cleanup()
    return result
  }

  static async openCollectPopup(
    tab: Browser.tabs.Tab,
    command = 'open_collect',
    authService: CollectAuthSession,
    { toolbar = false, resume, account }: {
      toolbar?: boolean
      resume?: CollectionResume
      account?: string
    } = {}
  ): Promise<ActionPopupSubmission | void> {
    if (command !== 'open_collect' || (resume && tab.url !== resume.url)) return
    tab = { ...tab }
    try {
      const { openPdfAction, openPdfSave } = await import('./pdfOperations')
      const fallback = (failure: PdfFailure) => toolbar
        ? openPdfSave(tab, { account, toolbar, failure })
        : openPdfAction(tab)
      if (tab.url?.startsWith('file:') && !(await browser.extension.isAllowedFileSchemeAccess())) {
        await fallback('permission')
        return
      }
      if (!/^(https?:\/\/|file:)/.test(tab.url || '')) { await fallback('unsupported'); return }
      let ready = await this.waitForContentScript(tab)
      if (!ready && tab.id != null) {
        try {
          await browser.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, files: ['/content-scripts/content.js'] })
          ready = await this.waitForContentScript(tab)
        } catch { /* Restricted sources still use the anchored toolbar recovery UI. */ }
      }
      if (!ready) {
        if (!resume) await fallback('injection')
        return
      }
      const probe = await browser.tabs.sendMessage(tab.id!, { action: MessageTypeAction.ContentScriptReady })
      if (resume && probe?.kind !== 'html') return
      if (probe?.kind === 'pdf' || tab.url?.startsWith('file:')) { await openPdfSave(tab, { account, toolbar }); return }
      if (!(await authService.checkLogin(tab))) return
      const showPopup = { action: MessageTypeAction.ShowCollectPopup }
      const response = toolbar
        ? await browser.tabs.sendMessage(tab.id!, { action: MessageTypeAction.SaveFromActionPopup, url: tab.url }, { frameId: 0 })
        : resume
          ? await browser.tabs.sendMessage(tab.id!, { ...showPopup, resume }, { frameId: 0 })
          : await browser.tabs.sendMessage(tab.id!, showPopup)
      analytics.track('click_extension_collect')
      if (toolbar) return response ?? { accepted: false }
    } catch (error) {
      logTabMessageError('[collect] failed to open popup:', error)
      if (toolbar) throw error
    }
  }

  static async openSetting(authService: AuthSession): Promise<void> {
    if (!(await authService.checkLogin())) return
    this.openTab(`${process.env.PUBLIC_BASE_URL}/user`)
  }

  static async notifyUrlUpdate(tab: Browser.tabs.Tab, url: string): Promise<void> {
    if (!(await this.isContentScriptReady(tab))) return

    try {
      await browser.tabs.sendMessage(tab.id!, { action: MessageTypeAction.PageUrlUpdate, url })
    } catch (error) {
      logTabMessageError('Error sending message to content script:', error)
    }
  }

  static async notifyBookmarkStatusUpdate(tab: Browser.tabs.Tab, bookmarkUid?: string): Promise<void> {
    if (!(await this.isContentScriptReady(tab))) return

    try {
      await browser.tabs.sendMessage(tab.id!, { action: MessageTypeAction.BookmarkStatusRefresh, bookmarkUid })
    } catch (error) {
      logTabMessageError('Error sending bookmark status to content script:', error)
    }
  }
}
