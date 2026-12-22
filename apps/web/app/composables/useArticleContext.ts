import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'

import { currentHeadingIndex, currentPageReadFraction, getReaderHeaderOffset } from '~/utils/readingProgress'

import { isSnapshotVideoFallback, snapshotTranslationTextWalker } from '~/components/Article/snapshotTranslationBlocks'

const TITLE_SELECTOR = '.bookmark-detail .article-title'
const BODY_SELECTOR = '.bookmark-detail .html-text'
const HEADING_SELECTOR = 'h2, h3'
const CONTENT_SELECTOR = '.snapshot-content'
// A heading counts as current once it reaches this far below the top bar.
const READING_LINE_GAP = 24
const JUMP_GAP = 12

const normalize = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()

function sourceHeadingText(heading: HTMLElement) {
  const walker = snapshotTranslationTextWalker(heading)
  let text = ''
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest('.translation-output')) text += (node as Text).data
  }
  return normalize(text)
}

export interface ArticleHeading {
  text: string
  level: 2 | 3
}

/**
 * Tracks the reader's article context: whether the in-article title has scrolled under the top bar,
 * the body's section headings, the current section, and the read fraction. Never scrolls on its own;
 * only jumpTo() moves the page.
 */
export function useArticleContext(getBody = () => document.querySelector<HTMLElement>(BODY_SELECTOR) ?? undefined) {
  const titlePast = ref(false)
  const title = ref('')
  const headings = shallowRef<ArticleHeading[]>([])
  const currentIndex = ref(-1)
  const fraction = ref(0)

  if (import.meta.server) return { titlePast, title, headings, currentIndex, fraction, jumpTo: () => {} }

  let elements: HTMLElement[] = []
  let frame = 0
  let collectFrame = 0
  let observer: MutationObserver | null = null

  const measure = () => {
    frame = 0
    const header = getReaderHeaderOffset()
    // The reader layout can be recreated while the page stays mounted; never measure detached headings.
    if (elements.some(el => !el.isConnected)) scheduleCollect()
    const titleEl = document.querySelector<HTMLElement>(TITLE_SELECTOR)
    title.value = titleEl?.textContent?.trim() ?? ''
    titlePast.value = !!titleEl && titleEl.getBoundingClientRect().bottom <= header
    currentIndex.value = currentHeadingIndex(elements.map(el => el.getBoundingClientRect().top), header + READING_LINE_GAP)
    fraction.value = currentPageReadFraction()
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(measure)
  }

  const collect = () => {
    collectFrame = 0
    const next = Array.from(getBody()?.querySelectorAll<HTMLElement>(HEADING_SELECTOR) ?? []).flatMap(element => {
      if (isSnapshotVideoFallback(element) || element.closest('.translation-output')) return []
      const text = sourceHeadingText(element)
      return text ? [{ element, text, level: element.tagName === 'H2' ? (2 as const) : (3 as const) }] : []
    })
    const changed = next.length !== elements.length || next.some(({ element, text }, i) => element !== elements[i] || text !== headings.value[i]?.text)
    if (changed) {
      elements = next.map(({ element }) => element)
      headings.value = next.map(({ text, level }) => ({ text, level }))
    }
    schedule()
  }
  const scheduleCollect = () => {
    if (!collectFrame) collectFrame = requestAnimationFrame(collect)
  }
  watch(getBody, scheduleCollect, { flush: 'post' })

  const touchesContent = (node: Node) =>
    node instanceof Element ? node.matches(CONTENT_SELECTOR) || !!node.querySelector(CONTENT_SELECTOR) || !!node.closest(CONTENT_SELECTOR) : !!node.parentElement?.closest(CONTENT_SELECTOR)
  const affectsContent = (record: MutationRecord) => {
    if (touchesContent(record.target)) return true
    for (const node of record.addedNodes) if (node instanceof Element && touchesContent(node)) return true
    for (const node of record.removedNodes) if (node instanceof Element && (node.matches(CONTENT_SELECTOR) || node.querySelector(CONTENT_SELECTOR))) return true
    return false
  }

  const jumpTo = (index: number) => {
    const el = elements[index]
    if (!el) return
    // An explicit navigation ends any pending reading-position restore.
    window.dispatchEvent(new Event('slax:reader-navigation'))
    const eink = document.documentElement.dataset.slaxTheme === 'eink'
    const top = el.getBoundingClientRect().top + window.scrollY - getReaderHeaderOffset() - JUMP_GAP
    // Translating passages along a smooth scroll changes the heading's destination mid-jump.
    const bilingual = getBody()?.classList.contains('bookmark-translation-body')
    window.scrollTo({ top: Math.max(0, top), behavior: bilingual ? 'instant' : eink ? 'auto' : 'smooth' })
  }

  onMounted(() => {
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    // The body renders late and is replaced on re-render (local takeover, YouTube or podcast article swaps), and the
    // whole reader layout is recreated when the page reloads its content. Observe a stable ancestor and react only to
    // mutations in or around the reading content, so the card's own live text does not trigger re-collects.
    observer = new MutationObserver(records => {
      if (records.some(affectsContent)) scheduleCollect()
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    collect()
  })

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    observer?.disconnect()
    if (frame) cancelAnimationFrame(frame)
    if (collectFrame) cancelAnimationFrame(collectFrame)
  })

  return { titlePast, title, headings, currentIndex, fraction, jumpTo }
}
