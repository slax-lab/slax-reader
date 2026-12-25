const joinURL = (...parts: string[]) =>
  parts.reduce((joined, part) => (joined ? `${joined.replace(/\/+$/, '')}/${part.replace(/^\/+/, '')}` : part), '')

export default defineNuxtPlugin({
  name: 'slax:route-chunk-recovery',
  setup(nuxtApp) {
    const router = useRouter()
    const config = useRuntimeConfig()

    const chunkErrors = new Set<unknown>()
    router.beforeEach(() => {
      chunkErrors.clear()
    })
    nuxtApp.hook('app:chunkError', ({ error }) => {
      chunkErrors.add(error)
    })
    router.onError((error, to) => {
      if (chunkErrors.has(error)) reloadNuxtApp({ path: joinURL(config.app.baseURL, to.fullPath), persistState: true })
    })
  }
})
