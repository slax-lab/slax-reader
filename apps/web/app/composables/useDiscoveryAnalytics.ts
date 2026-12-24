import { eventLog } from '@/utils/analytics'
import { type DiscoveryCollectionPlacement, discoveryEntry, type DiscoverySection, furthestVisiblePosition, reachedScrollDepths } from '~/utils/discoveryAnalytics'

import type { Ref } from 'vue'

const STRIP_SETTLE_MS = 800
const FILTER_SETTLE_MS = 1000

const track = (eventName: string, properties: Record<string, unknown> = {}) => eventLog({ event_name: eventName, properties: { screen_name: 'discovery', ...properties } })
const clicked = (elementId: string, properties: Record<string, unknown> = {}) => track('element_clicked', { element_id: elementId, ...properties })

/**
 * Discover's first-party engagement events. Elements opt in through data attributes, so one delegated listener sees
 * article opens, including middle clicks and the panel that is teleported to the body:
 * `data-discovery-article` (bookmark id) with `data-collection-id`, `data-placement`, `data-position` and `data-match`,
 * `data-discovery-element` (element id) with an optional `data-collection-id`, and `data-discovery-section`.
 */
export function useDiscoveryAnalytics(options: { signedIn: Ref<boolean>; personalized: Ref<boolean>; query: Ref<string>; resultCount: Ref<number> }) {
  const sectionsSeen = new Set<string>()
  const depthsSeen = new Set<number>()
  let observer: IntersectionObserver | undefined
  let scrollFrame = 0
  let stripTimer: ReturnType<typeof setTimeout> | undefined
  let stripReported = -1
  let filterTimer: ReturnType<typeof setTimeout> | undefined
  let filterReported = ''
  let panel: { code: string; openedAt: number } | undefined

  const sectionViewed = (section: DiscoverySection) => {
    if (sectionsSeen.has(section)) return
    sectionsSeen.add(section)
    track('discovery_section_viewed', { section })
  }

  const onClick = (event: MouseEvent) => {
    if (event.type === 'auxclick' && event.button !== 1) return
    if (!(event.target instanceof Element)) return
    const article = event.target.closest<HTMLElement>('[data-discovery-article]')
    if (article) {
      const { discoveryArticle, collectionId, placement, position, match } = article.dataset
      clicked('discovery_article_open', { bookmark_id: discoveryArticle, collection_id: collectionId, placement, position: Number(position), match: match === 'true' })
      return
    }
    const element = event.target.closest<HTMLElement>('[data-discovery-element]')
    if (element) clicked(element.dataset.discoveryElement!, element.dataset.collectionId ? { collection_id: element.dataset.collectionId } : {})
  }

  const onScroll = () => {
    if (scrollFrame) return
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0
      for (const depth of reachedScrollDepths(window.scrollY + window.innerHeight, document.documentElement.scrollHeight)) {
        if (depthsSeen.has(depth)) continue
        depthsSeen.add(depth)
        track('discovery_scroll_depth', { depth })
      }
    })
  }

  const stripPosition = (strip: HTMLElement) =>
    furthestVisiblePosition(
      [...strip.children].map(item => ({ left: (item as HTMLElement).offsetLeft - strip.offsetLeft, width: (item as HTMLElement).offsetWidth })),
      strip.scrollLeft,
      strip.clientWidth
    )

  /** Bind to the strip's scroll event; the items visible before any scrolling are not counted as a swipe. */
  const onStripScroll = (event: Event) => {
    const strip = event.currentTarget as HTMLElement
    clearTimeout(stripTimer)
    stripTimer = setTimeout(() => {
      const position = stripPosition(strip)
      if (position <= stripReported) return
      stripReported = position
      track('discovery_strip_scrolled', { max_position: position, item_count: strip.children.length })
    }, STRIP_SETTLE_MS)
  }

  const collectionOpened = (code: string, placement: DiscoveryCollectionPlacement) => {
    closePanel()
    panel = { code, openedAt: Date.now() }
    clicked('discovery_collection_open', { collection_id: code, placement })
  }

  const closePanel = () => {
    if (!panel) return
    track('discovery_panel_closed', { collection_id: panel.code, duration_ms: Date.now() - panel.openedAt })
    panel = undefined
  }

  watch(options.query, value => {
    clearTimeout(filterTimer)
    filterTimer = setTimeout(() => {
      const query = value.trim()
      if (!query || query === filterReported) return
      filterReported = query
      track('discovery_filter_used', { query_length: [...query].length, result_count: options.resultCount.value })
    }, FILTER_SETTLE_MS)
  })

  onMounted(() => {
    track('screen_viewed', { signed_in: options.signedIn.value, personalized: options.personalized.value, ...discoveryEntry(window.location.href, document.referrer) })
    document.addEventListener('click', onClick, true)
    document.addEventListener('auxclick', onClick, true)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    const strip = document.querySelector<HTMLElement>('[data-discovery-section="strip"] .dp-strip')
    if (strip) stripReported = stripPosition(strip)
    if (typeof IntersectionObserver === 'undefined') return
    // A section counts once it reaches the upper 80% of the viewport
    observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          const section = (entry.target as HTMLElement).dataset.discoverySection as DiscoverySection
          if (!entry.isIntersecting) continue
          observer?.unobserve(entry.target)
          sectionViewed(section)
        }
      },
      { rootMargin: '0px 0px -20% 0px' }
    )
    document.querySelectorAll('[data-discovery-section]').forEach(section => observer!.observe(section))
  })

  onBeforeUnmount(() => {
    closePanel()
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('auxclick', onClick, true)
    window.removeEventListener('scroll', onScroll)
    cancelAnimationFrame(scrollFrame)
    clearTimeout(stripTimer)
    clearTimeout(filterTimer)
    observer?.disconnect()
  })

  return { sectionViewed, collectionOpened, panelClosed: closePanel, onStripScroll }
}
