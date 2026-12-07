import { parseAppDocumentAppearance, resolveAppDocumentAppearance } from '~/utils/appDocumentAppearance'

export default defineNuxtPlugin(nuxtApp => {
  const router = useRouter()
  // This is the value observed by Nuxt Color Mode's HTML attributes and classes.
  const colorMode = useState<{ value: string }>('color-mode')
  router.afterEach((to, _from, failure) => {
    if (failure) return
    const mode = resolveAppDocumentAppearance(to.path, to.query['slax-embed-appearance'])
    if (mode) {
      document.documentElement.dataset.colorModeForced = mode
    } else if (!to.meta.colorMode) {
      delete document.documentElement.dataset.colorModeForced
    }
  })

  function applyAppearance() {
    const { path, query } = router.currentRoute.value
    if (!resolveAppDocumentAppearance(path, query['slax-embed-appearance']) || !nuxtApp.$colorMode.forced) return
    const mode = parseAppDocumentAppearance(document.documentElement.dataset.colorModeForced)
    // A history update triggers WebView load callbacks and resets the deletion notice's read gate.
    if (mode) colorMode.value.value = mode
  }
  // The static agreement documents do not hydrate. Hydrated documents also keep
  // Nuxt's reactive value in sync with a palette change sent by the native host.
  nuxtApp.hook('app:mounted', () => {
    window.addEventListener('slax:app-document-appearance', applyAppearance)
    applyAppearance()
  })
})
