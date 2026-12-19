import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

import { currentHeadingIndex, currentPageReadFraction, getReaderHeaderOffset } from '~/utils/readingProgress'

const TITLE_SELECTOR = '.bookmark-detail .article-title'
const BODY_SELECTOR = '.bookmark-detail .html-text'
const HEADING_SELECTOR = 'h2, h3'
// A heading counts as current once it reaches this far below the top bar.
const READING_LINE_GAP = 24
const JUMP_GAP = 12

export interface ArticleHeading {
  text: string
  level: 2 | 3
}

/**
 * Tracks the reader's article context: whether the in-article title has scrolled under the top bar,
 * the body's section headings, the current section, and the read fraction. Never scrolls on its own;
 * only jumpTo() moves the page.
 */
export function useArticleContext() {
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
    const body = document.querySelector<HTMLElement>(BODY_SELECTOR)
    const next = body ? [...body.querySelectorAll<HTMLElement>(HEADING_SELECTOR)].filter(el => el.textContent?.trim()) : []
    const changed = next.length !== elements.length || next.some((el, i) => el !== elements[i] || el.textContent?.trim() !== headings.value[i]?.text)
    if (changed) {
      elements = next
      headings.value = next.map(el => ({ text: el.textContent!.replace(/\s+/g, ' ').trim(), level: el.tagName === 'H2' ? 2 : 3 }))
    }
    schedule()
  }
  const scheduleCollect = () => {
    if (!collectFrame) collectFrame = requestAnimationFrame(collect)
  }

  const jumpTo = (index: number) => {
    const el = elements[index]
    if (!el) return
    // An explicit navigation ends any pending reading-position restore.
    window.dispatchEvent(new Event('slax:reader-navigation'))
    const eink = document.documentElement.dataset.slaxTheme === 'eink'
    const top = el.getBoundingClientRect().top + window.scrollY - getReaderHeaderOffset() - JUMP_GAP
    window.scrollTo({ top: Math.max(0, top), behavior: eink ? 'auto' : 'smooth' })
  }

  onMounted(() => {
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    // The body renders late and is replaced on re-render (local takeover, YouTube or podcast article swaps).
    // Watch only the reading content, not the top bar, so the card's own live text does not trigger re-collects.
    const root = document.querySelector('.bookmark-detail .snapshot-content')
    if (root) {
      observer = new MutationObserver(scheduleCollect)
      observer.observe(root, { childList: true, subtree: true, characterData: true })
    }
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
