import { type Ref, watch } from 'vue'

import { getHeaderOffset } from './useReadingPosition'

// Differences up to this size are rounding of the anchor's own scroll writes, not another writer.
export const FOREIGN_SCROLL_TOLERANCE = 1
// A width change is over once no width change has been observed for this long.
export const WIDTH_SETTLE_MS = 150
// The probe sits just below the top bar, on the reading line that reading-position restore uses.
const READING_LINE_INSET = 10

export interface ReflowAnchorEnvironment<A> {
  /** Current window scroll offset. */
  scrollY(): number
  scrollBy(delta: number): void
  /** Anchor at the reading line, or null when nothing can be anchored. */
  capture(): A | null
  /** Screen offset of the anchor's reference point; null when the anchor is no longer in the document. */
  offset(anchor: A): number | null
  /** Screen offset of the anchor's reference point at capture time. */
  initialOffset(anchor: A): number
  setTimer(callback: () => void, ms: number): unknown
  clearTimer(id: unknown): void
}

/**
 * Keeps the text at the reading line in place while the article column changes width.
 * Whoever moved the page last wins: when the scroll offset differs from the one this controller
 * last wrote or observed, another writer (the reader or a navigation) moved the page, so the
 * controller does not correct that frame and holds the newly reached position instead.
 */
export function createReflowAnchor<A>(env: ReflowAnchorEnvironment<A>) {
  let anchor: A | null = null
  let recorded = 0
  let width: number | null = null
  let changing = false
  let settle: unknown = null

  const refresh = () => {
    recorded = env.scrollY()
    // At the very top the article stays at the top.
    anchor = recorded < 1 ? null : env.capture()
  }

  const endChange = () => {
    settle = null
    changing = false
    refresh()
  }

  const holdChange = () => {
    changing = true
    if (settle !== null) env.clearTimer(settle)
    settle = env.setTimer(endChange, WIDTH_SETTLE_MS)
  }

  /** A scroll happened outside a width change; keep the anchor current for the next change. */
  const onScroll = () => {
    if (!changing) refresh()
  }

  /** The article content box was laid out at this width. Runs after layout and before paint. */
  const onResize = (next: number) => {
    // Any width difference rewraps text, including the sub-pixel steps at the end of a transition.
    if (width === null || next === width) {
      width = next
      // Height-only change (images, text size): their own handlers own the position.
      if (!changing) refresh()
      return
    }
    width = next
    holdChange()
    if (Math.abs(env.scrollY() - recorded) > FOREIGN_SCROLL_TOLERANCE || anchor === null) {
      refresh()
      return
    }
    const now = env.offset(anchor)
    if (now === null) {
      refresh()
      return
    }
    const delta = now - env.initialOffset(anchor)
    if (Math.abs(delta) >= 0.5) env.scrollBy(delta)
    recorded = env.scrollY()
  }

  const dispose = () => {
    if (settle !== null) env.clearTimer(settle)
    settle = null
    anchor = null
    changing = false
    width = null
  }

  return { onResize, onScroll, refresh, dispose, isChanging: () => changing }
}

type TextAnchor = { kind: 'text'; node: Text; offset: number; top: number }
type BlockAnchor = { kind: 'block'; element: Element; fraction: number; top: number }
export type ProseAnchor = TextAnchor | BlockAnchor

const BLOCKS = 'p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, figure, td, div'
const MEDIA = 'img, video, iframe'
const NESTED_BLOCKS = 'div, p, ul, ol, table, figure'

export function selectProseBlocks(prose: HTMLElement, includeMedia = false): Element[] {
  const selector = includeMedia ? `${BLOCKS}, ${MEDIA}` : BLOCKS
  return Array.from(prose.querySelectorAll(selector)).filter(element => element.localName !== 'div' || !element.querySelector(NESTED_BLOCKS))
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }
  if (typeof doc.caretPositionFromPoint === 'function') {
    const position = doc.caretPositionFromPoint(x, y)
    if (position) return { node: position.offsetNode, offset: position.offset }
  }
  if (typeof doc.caretRangeFromPoint === 'function') {
    const range = doc.caretRangeFromPoint(x, y)
    return range ? { node: range.startContainer, offset: range.startOffset } : null
  }
  return null
}

function charTop(node: Text, offset: number): number | null {
  if (!node.isConnected || !node.length) return null
  const start = Math.min(offset, node.length - 1)
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, start + 1)
  const rect = range.getClientRects()[0]
  return rect ? rect.top : null
}

export function captureProseAnchor(prose: HTMLElement, line: number): ProseAnchor | null {
  const box = prose.getBoundingClientRect()
  if (box.width <= 0 || box.bottom <= line || box.top > line) return null
  const caret = caretAt(box.left + Math.min(40, box.width / 4), line)
  if (caret && caret.node.nodeType === Node.TEXT_NODE && prose.contains(caret.node)) {
    const node = caret.node as Text
    const top = charTop(node, caret.offset)
    // A caret snapped to a line far from the reading line (gap, image) is not the passage being read.
    if (top !== null && Math.abs(top - line) < 80) return { kind: 'text', node, offset: caret.offset, top }
  }
  const element = selectProseBlocks(prose, true).find(item => {
    const rect = item.getBoundingClientRect()
    return rect.height > 0 && rect.top <= line && rect.bottom > line
  })
  if (!element) return null
  const rect = element.getBoundingClientRect()
  const fraction = (line - rect.top) / rect.height
  return { kind: 'block', element, fraction, top: line }
}

export function proseAnchorOffset(anchor: ProseAnchor): number | null {
  if (anchor.kind === 'text') return charTop(anchor.node, anchor.offset)
  if (!anchor.element.isConnected) return null
  const rect = anchor.element.getBoundingClientRect()
  return rect.top + anchor.fraction * rect.height
}

/** Keeps the passage at the reading line in place when the article column changes width. */
export function useReflowAnchor(prose: Ref<HTMLElement | undefined>) {
  if (import.meta.server || typeof ResizeObserver === 'undefined') return
  const controller = createReflowAnchor<ProseAnchor>({
    scrollY: () => window.scrollY,
    scrollBy: delta => window.scrollBy({ top: delta, behavior: 'instant' }),
    capture: () => (prose.value ? captureProseAnchor(prose.value, getHeaderOffset() + READING_LINE_INSET) : null),
    offset: proseAnchorOffset,
    initialOffset: anchor => anchor.top,
    setTimer: (callback, ms) => window.setTimeout(callback, ms),
    clearTimer: id => window.clearTimeout(id as number)
  })
  // Native scroll anchoring adjusts the page during a window resize, which would read as another
  // writer. Resize events run before that frame's layout, so pausing it here leaves the frame to us.
  const root = document.documentElement
  let nativeTimer = 0
  let pausedFrom: string | null = null
  const resumeNative = () => {
    nativeTimer = 0
    if (pausedFrom === null) return
    root.style.overflowAnchor = pausedFrom
    pausedFrom = null
  }
  const onWindowResize = () => {
    if (pausedFrom === null) {
      pausedFrom = root.style.overflowAnchor
      root.style.overflowAnchor = 'none'
    }
    window.clearTimeout(nativeTimer)
    nativeTimer = window.setTimeout(resumeNative, WIDTH_SETTLE_MS)
  }
  let frame = 0
  const onScroll = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      controller.onScroll()
    })
  }
  watch(
    prose,
    (element, _, onCleanup) => {
      if (!element) return
      const observer = new ResizeObserver(entries => {
        const entry = entries[entries.length - 1]
        if (entry) controller.onResize(entry.contentRect.width)
      })
      observer.observe(element)
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('resize', onWindowResize)
      onCleanup(() => {
        observer.disconnect()
        window.removeEventListener('scroll', onScroll)
        window.removeEventListener('resize', onWindowResize)
        window.clearTimeout(nativeTimer)
        resumeNative()
        cancelAnimationFrame(frame)
        frame = 0
        controller.dispose()
      })
    },
    { immediate: true, flush: 'post' }
  )
}
