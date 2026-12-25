import { createApp } from 'vue'

import CollectPopup from '@/components/Collect.vue'
import SidePanel from '@/components/SidePanel.vue'

import { MessageTypeAction } from '@/config/message'
import { readerPageMatches } from '@/config/pageMatches'

import { initializeLocaleClient } from '@/utils/localeClient'
import { startLocaleRelay } from '@/utils/localeRelay'
import { mountPdfCollectSurface } from '@/utils/pdfSurface'
import { watchPinnedStatus } from '@/utils/pinnedStatus'
import { startPopupInboxRelay } from '@/utils/popupInboxRelay'

import '@/styles/reset.scss'
import 'uno.css'
import { analytics } from '#analytics'

const extensionInvalidate = () => {
  // console.error('extension invalidated')
}

const styleReset = () => {
  document.documentElement.style.transformStyle = 'flat' // revert transformStyle to avoid 3d issue (affecting fixed position)
}

export default defineContentScript({
  matches: [...readerPageMatches],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const isPdf = location.protocol === 'file:' || document.contentType?.split(';', 1)[0].trim().toLowerCase() === 'application/pdf'
    const localeClient = initializeLocaleClient()
    const stopRelay = startLocaleRelay()
    const stopPopupInboxRelay = startPopupInboxRelay()
    let invalidated = false
    ctx.onInvalidated(() => {
      invalidated = true
      localeClient.dispose()
      stopRelay()
      stopPopupInboxRelay()
    })
    let localeTimer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      localeClient.ready,
      new Promise<void>(resolve => {
        localeTimer = setTimeout(resolve, 300)
      })
    ])
    clearTimeout(localeTimer)
    if (invalidated) return
    styleReset()

    ctx.onInvalidated(extensionInvalidate)
    const collectUI = await createShadowRootUi(ctx, {
      name: 'slax-reader-modal',
      position: 'overlay',
      zIndex: 99999999999,
      anchor: 'body',
      append: 'after',
      css: `
      html{
        z-index: 99999999999 !important;
      }
    `,
      onMount: container => {
        container.style.position = 'fixed'
        container.style.visibility = 'visible'
        container.style.zIndex = '99999999999'
        if (isPdf) return mountPdfCollectSurface(container)
        const app = createApp(CollectPopup, {
          browser
        })
        app.mount(container)
        return app
      },
      onRemove: app => {
        app?.unmount()
      }
    })

    if (invalidated) return
    collectUI.mount()

    // Register the probe as soon as the collector can receive commands. The sidebar may
    // still be initializing, and SPA navigations need a reply without remounting this UI.
    const onReadyProbe = (message: unknown, _sender: Browser.runtime.MessageSender, sendResponse: (response: { ready: boolean; kind: 'html' | 'pdf' }) => void) => {
      if ((message as { action?: string } | null)?.action !== MessageTypeAction.ContentScriptReady) return false
      sendResponse({ ready: true, kind: isPdf ? 'pdf' : 'html' })
      return false
    }
    browser.runtime.onMessage.addListener(onReadyProbe)
    ctx.onInvalidated(() => browser.runtime.onMessage.removeListener(onReadyProbe))

    if (isPdf) {
      void browser.runtime.sendMessage({ action: MessageTypeAction.ContentScriptReady }).catch(() => {})
      return
    }

    const panelUI = await createShadowRootUi(ctx, {
      name: 'slax-reader-panel',
      position: 'overlay',
      alignment: 'top-left',
      anchor: 'body',
      append: 'before',
      css: `
      :host {
        /* Override WXT's host reset and preserve document coordinates for selection menus. */
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        /* Keep the collector above the sidebar. */
        z-index: 2147483646 !important;
      }

      @media print {
        :host {
          display: none !important;
        }
      }
    `,
      onMount: container => {
        try {
          analytics.autoTrack(container)
        } catch (e) {}

        const app = createApp(SidePanel, {
          browser
        })
        app.mount(container)
        return app
      },
      onRemove: app => {
        app?.unmount()
      }
    })

    panelUI.mount()

    watchPinnedStatus(panelUI.shadowHost)

    void browser.runtime.sendMessage({ action: MessageTypeAction.ContentScriptReady }).catch(error => {
      console.warn('[collect] failed to announce readiness:', error)
    })
  }
})
