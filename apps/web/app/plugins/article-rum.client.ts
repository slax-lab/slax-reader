import { articleBrowserTimings, articleNavigationCache, type ArticleNavigationTiming, articleRumAudience, articleRumCohort } from '~/utils/articleRum'

import { ARTICLE_RUM_PATH, type ArticleRumObservation } from '@slax-reader/contracts/article-rum'

export default defineNuxtPlugin({
  name: 'article-rum',
  enforce: 'pre',
  setup() {
    if (window.top !== window || !window.performance || navigator.webdriver) return
    if ('prerendering' in document && document.prerendering === true) return
    const navigation = performance.getEntriesByType('navigation')[0] as ArticleNavigationTiming | undefined
    if (!navigation || (navigation.activationStart ?? 0) > 0 || navigation.responseStatus >= 400) return
    const documentTiming = navigation
    const pathname = new URL(documentTiming.name).pathname.replace(/\/$/, '')
    const cohort = articleRumCohort(pathname)
    if (!cohort) return

    const config = useRuntimeConfig()
    const apiBase = config.public.DWEB_API_BASE_URL
    const build = config.app.buildId
    if (!apiBase || !build) return

    const error = useError()
    const router = useRouter()
    // Nuxt can settle an initial client redirect before this plugin runs.
    if (router.currentRoute.value.path.replace(/\/$/, '') !== pathname) return
    const firstHiddenAt = () => performance.getEntriesByName('hidden', 'visibility-state')[0]?.startTime
    const hiddenAtSetup = firstHiddenAt()
    const initiallyHidden = hiddenAtSetup === 0 || (hiddenAtSetup === undefined && document.visibilityState === 'hidden')
    const view: Pick<ArticleRumObservation, 'version' | 'build' | 'cohort' | 'device' | 'browser'> = {
      version: 1,
      build,
      cohort,
      ...articleRumAudience(navigator.userAgent)
    }
    const candidates: LargestContentfulPaint[] = []
    const observer = !initiallyHidden && globalThis.PerformanceObserver?.supportedEntryTypes?.includes('largest-contentful-paint')
      ? new PerformanceObserver(list => { candidates.push(...(list.getEntries() as LargestContentfulPaint[])) })
      : undefined
    observer?.observe({ type: 'largest-contentful-paint', buffered: true })
    let done = false
    const events = new AbortController()
    const { signal } = events

    function finish(boundary = performance.now()) {
      if (done) return
      done = true
      events.abort()
      removeRouteHook()
      if (observer) {
        // The last paint can be queued while input or navigation is already being handled.
        candidates.push(...(observer.takeRecords() as LargestContentfulPaint[]))
        observer.disconnect()
      }
      // Errors can be resolved by Nuxt after setup, including on browsers without a response status.
      if (error.value) return
      const stopAt = Math.min(boundary, hiddenAtSetup ?? Infinity, firstHiddenAt() ?? Infinity)
      const lcp = candidates.findLast(entry => entry.startTime < stopAt)
      const timings = articleBrowserTimings(documentTiming, lcp, url =>
        performance.getEntriesByName(url, 'resource') as PerformanceResourceTiming[]
      )
      if (!timings) return
      const observation: ArticleRumObservation = { ...view, ...timings, html_cache: articleNavigationCache(documentTiming) }
      void fetch(apiBase.replace(/\/$/, '') + ARTICLE_RUM_PATH, {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        keepalive: true,
        body: JSON.stringify(observation)
      }).catch(() => {})
    }
    const removeRouteHook = router.afterEach((to, _from, failure) => {
      if (!failure && to.path.replace(/\/$/, '') !== pathname) finish()
    })

    function finishOnInput(event: Event) {
      if (event.isTrusted) queueMicrotask(() => finish(event.timeStamp))
    }
    window.addEventListener('click', finishOnInput, { capture: true, signal })
    window.addEventListener('keydown', finishOnInput, { capture: true, signal })
    document.addEventListener('visibilitychange', event => {
      if (document.visibilityState === 'hidden') finish(event.timeStamp)
    }, { signal })
    window.addEventListener('pagehide', event => finish(event.timeStamp), { signal })
    if (initiallyHidden || hiddenAtSetup !== undefined) {
      if (document.readyState === 'complete') queueMicrotask(() => finish())
      else window.addEventListener('load', () => finish(), { once: true, signal })
    }
  }
})
