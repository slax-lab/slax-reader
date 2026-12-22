import { registerSW } from 'virtual:pwa-register'

export default defineNuxtPlugin({
  name: 'slax:pwa-register',
  setup() {
    const standaloneQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)') : null
    const isStandalone = () => !!standaloneQuery?.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
    // `pwaOpen` reads only `isPWAInstalled`, which once true stays true for the page.
    const pwa = reactive({ isPWAInstalled: isStandalone() })
    standaloneQuery?.addEventListener?.('change', event => {
      if (event.matches) pwa.isPWAInstalled = true
    })

    if ('serviceWorker' in navigator) {
      try {
        registerSW({
          immediate: true,
          // In autoUpdate mode vite-plugin-pwa reloads the page on activation if this callback is omitted.
          onNeedReload() {},
          onRegisterError() {
            // Registration failure only removes offline assets and installability.
          }
        })
      } catch {
        // As above.
      }
    }

    return { provide: { pwa } }
  }
})
