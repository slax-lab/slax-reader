import { articleBrowserTimings, articleNavigationCache, articleRumAudience, articleRumCohort } from '~/utils/articleRum'

import { ARTICLE_RUM_PATH, type ArticleRumObservation } from '@slax-reader/contracts/article-rum'
import { type LCPMetric, onLCP } from 'web-vitals'

export default defineNuxtPlugin({
  name: 'article-rum',
  enforce: 'pre',
  setup() {
    if (window.top !== window || !window.performance || navigator.webdriver || document.prerendering) return
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (!navigation || (navigation.activationStart ?? 0) > 0 || navigation.responseStatus >= 400) return
    const documentTiming = navigation
    const cohort = articleRumCohort(new URL(documentTiming.name).pathname)
    if (!cohort) return

    const config = useRuntimeConfig()
    const apiBase = config.public.DWEB_API_BASE_URL
    const build = config.app.buildId
    if (!apiBase || !build) return

    const error = useError()
    const router = useRouter()
    const initiallyHidden = document.visibilityState === 'hidden'
    const view: Pick<ArticleRumObservation, 'version' | 'build' | 'cohort' | 'device' | 'browser'> = {
      version: 1,
      build,
      cohort,
      ...articleRumAudience(navigator.userAgent)
    }
    let lcp: LCPMetric | undefined
    let done = false
    const events = new AbortController()
    const { signal } = events

    function finish() {
      if (done) return
      done = true
      events.abort()
      removeRouteHook()
      // Errors can be resolved by Nuxt after setup, including on browsers without a response status.
      if (error.value) return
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
    const removeRouteHook = router.afterEach((to, from, failure) => {
      if (!failure && from.matched.length && to.path !== from.path) finish()
    })

    if (!initiallyHidden) {
      onLCP(sample => { lcp = sample }, { reportAllChanges: true })
    }

    function finishOnInput(event: Event) {
      if (event.isTrusted) queueMicrotask(finish)
    }
    window.addEventListener('click', finishOnInput, { capture: true, signal })
    window.addEventListener('keydown', finishOnInput, { capture: true, signal })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') queueMicrotask(finish)
    }, { signal })
    window.addEventListener('pagehide', finish, { signal })
    if (initiallyHidden) {
      if (document.readyState === 'complete') queueMicrotask(finish)
      else window.addEventListener('load', finish, { once: true, signal })
    }
  }
})
