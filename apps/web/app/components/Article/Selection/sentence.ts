/**
 * Sentence-level helpers for the Web article selection.
 *
 * Sentences are found in a block's rendered text (see `renderedTextOf`), restricted to the text
 * nodes the mark renderer traverses, and mapped back to DOM points for selection.
 */

export type GetTextNodes = (element: HTMLElement) => Node[]

export type SentenceContext = { before: string; after: string }

const BLOCK_DISPLAY_PREFIXES = ['block', 'list-item', 'table-cell', 'table-caption', 'flex', 'grid', 'flow-root']

function segmenter(granularity: 'sentence' | 'word'): Intl.Segmenter | null {
  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') return null
  const locale = (typeof document !== 'undefined' && document.documentElement.lang) || undefined
  return new Intl.Segmenter(locale, { granularity })
}

/** Nearest block-level ancestor of `node` that lies inside `root` (inclusive). */
export function blockOf(node: Node, root: HTMLElement): HTMLElement | null {
  let el: HTMLElement | null = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement
  while (el && root.contains(el)) {
    const display = el.ownerDocument.defaultView?.getComputedStyle(el).display ?? 'block'
    if (el === root || BLOCK_DISPLAY_PREFIXES.some(p => display.startsWith(p))) return el
    el = el.parentElement
  }
  return null
}

type Point = [Node, number]

/**
 * A block's text for sentence segmentation, with a map back to DOM boundary points.
 *
 * Segmentation must follow the rendered text, not the raw text nodes, and sentence boundaries
 * come from paragraphs, not from line layout. Collapsible whitespace (including source line
 * breaks) becomes one space. A single line break — a `<br>`, or a newline that `white-space`
 * preserves — also becomes a space, because hard-wrapped prose continues a sentence across
 * lines. A paragraph break — a nested block boundary, or two or more consecutive line breaks
 * such as `<br><br>` — becomes `\n`, which the segmenter treats as a sentence boundary.
 *
 * Character `i` of `text` spans DOM points `starts[i]`..`ends[i]`; `indexOf` maps a text node
 * offset to a `text` index.
 */
export type RenderedText = { text: string; starts: Point[]; ends: Point[]; indexOf: Map<Node, number[]> }

const PRESERVES_NEWLINES = ['pre', 'pre-wrap', 'pre-line', 'break-spaces']
const PRESERVES_SPACES = ['pre', 'pre-wrap', 'break-spaces']
const WHITESPACE = /[ \t\n\r\f]/

export function renderedTextOf(block: HTMLElement, getTextNodes: GetTextNodes): RenderedText {
  const view = block.ownerDocument.defaultView
  const included = new Set(getTextNodes(block))
  const out: RenderedText = { text: '', starts: [], ends: [], indexOf: new Map() }
  const chars: string[] = []
  // True at the block start and after a space or break: further collapsible whitespace is dropped.
  let collapsing = true
  // Line breaks seen since the last visible character; resolved when the next one arrives.
  let pending: { lines: number; paragraph: boolean; start: Point; end: Point } | null = null
  const emit = (ch: string, start: Point, end: Point) => {
    chars.push(ch)
    out.starts.push(start)
    out.ends.push(end)
  }
  const lineBreak = (start: Point, end: Point, paragraph = false) => {
    if (pending) {
      pending.lines++
      pending.paragraph ||= paragraph
      pending.end = end
    } else pending = { lines: 1, paragraph, start, end }
  }
  const flushBreak = () => {
    if (!pending) return
    const { lines, paragraph, start, end } = pending
    pending = null
    collapsing = true
    if (!chars.length) return
    const ch = paragraph || lines > 1 ? '\n' : ' '
    const last = chars.length - 1
    if (chars[last] === ' ' || (ch === ' ' && chars[last] === '\n')) {
      // Merge with the preceding space; a paragraph break upgrades it.
      if (ch === '\n') chars[last] = '\n'
      out.ends[last] = end
      return
    }
    emit(ch, start, end)
  }
  const pointBefore = (n: Node): Point => [n.parentNode!, Array.prototype.indexOf.call(n.parentNode!.childNodes, n)]
  const pointAfter = (n: Node): Point => [n.parentNode!, Array.prototype.indexOf.call(n.parentNode!.childNodes, n) + 1]

  const walkText = (t: Text) => {
    const data = t.data
    const ws = (t.parentElement && view?.getComputedStyle(t.parentElement).whiteSpace) || 'normal'
    const keepNewlines = PRESERVES_NEWLINES.includes(ws)
    const keepSpaces = PRESERVES_SPACES.includes(ws)
    const map: number[] = new Array(data.length + 1)
    for (let i = 0; i < data.length; i++) {
      const ch = data[i]!
      map[i] = chars.length
      if (ch === '\n' && keepNewlines) {
        lineBreak([t, i], [t, i + 1])
      } else if (WHITESPACE.test(ch) && (pending || !keepSpaces)) {
        // Whitespace next to a line break belongs to the break.
        if (pending) pending.end = [t, i + 1]
        else if (collapsing) {
          if (chars[chars.length - 1] === ' ') out.ends[chars.length - 1] = [t, i + 1]
        } else {
          emit(' ', [t, i], [t, i + 1])
          collapsing = true
        }
      } else {
        flushBreak()
        map[i] = chars.length
        emit(ch, [t, i], [t, i + 1])
        collapsing = false
      }
    }
    map[data.length] = chars.length
    out.indexOf.set(t, map)
  }

  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      if (included.has(n)) walkText(n as Text)
      return
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return
    const el = n as HTMLElement
    if (el.tagName === 'BR') return lineBreak(pointBefore(el), pointAfter(el))
    const display = view?.getComputedStyle(el).display ?? 'inline'
    if (display === 'none') return
    const isBlock = el !== block && BLOCK_DISPLAY_PREFIXES.some(p => display.startsWith(p))
    if (isBlock) lineBreak(pointBefore(el), [el, 0], true)
    el.childNodes.forEach(walk)
    if (isBlock) lineBreak([el, el.childNodes.length], pointAfter(el), true)
  }
  walk(block)
  out.text = chars.join('')
  return out
}

/** Index in `view.text` of the boundary point (node, offset) within `block`. */
export function offsetInBlock(block: HTMLElement, view: RenderedText, node: Node, offset: number): number {
  const map = view.indexOf.get(node)
  if (map) return map[Math.min(offset, map.length - 1)]!
  // Element boundary: the index of the first included text node at or after the point.
  const point = block.ownerDocument.createRange()
  point.setStart(node, offset)
  for (const [t, m] of view.indexOf) {
    if (point.comparePoint(t, 0) >= 0) return m[0]!
  }
  return view.text.length
}

/** DOM range covering `view.text[start, end)`. */
function rangeOfText(block: HTMLElement, view: RenderedText, start: number, end: number): Range {
  const range = block.ownerDocument.createRange()
  range.setStart(...view.starts[start]!)
  range.setEnd(...view.ends[end - 1]!)
  return range
}

/** Sentence containing text offset `index`; the end excludes trailing whitespace. */
export function sentenceBounds(text: string, index: number): { start: number; end: number } {
  const seg = segmenter('sentence')
  if (!seg) return { start: 0, end: text.trimEnd().length }
  for (const s of seg.segment(text)) {
    const end = s.index + s.segment.length
    if ((index >= s.index && index < end) || (index === end && end === text.length)) {
      return { start: s.index, end: s.index + s.segment.trimEnd().length }
    }
  }
  return { start: 0, end: text.trimEnd().length }
}

/** Range covering the whole sentence that contains the boundary point (node, offset). */
export function sentenceRangeAt(node: Node, offset: number, root: HTMLElement, getTextNodes: GetTextNodes): Range | null {
  const block = blockOf(node, root)
  if (!block) return null
  const view = renderedTextOf(block, getTextNodes)
  if (!view.text.trim()) return null
  const { start, end } = sentenceBounds(view.text, offsetInBlock(block, view, node, offset))
  if (end <= start) return null
  return rangeOfText(block, view, start, end)
}

/** Smallest range that covers both ranges. */
export function unionRange(a: Range, b: Range): Range {
  const r = a.cloneRange()
  if (b.compareBoundaryPoints(Range.START_TO_START, a) < 0) r.setStart(b.startContainer, b.startOffset)
  if (b.compareBoundaryPoints(Range.END_TO_END, a) > 0) r.setEnd(b.endContainer, b.endOffset)
  return r
}

/**
 * Text that completes `range` to whole sentences: from the start of the sentence containing the
 * range start to the end of the sentence containing the range end. Returns null when the range
 * already starts and ends on sentence boundaries.
 */
export function sentenceContextOf(range: Range, root: HTMLElement, getTextNodes: GetTextNodes): SentenceContext | null {
  const startBlock = blockOf(range.startContainer, root)
  const endBlock = blockOf(range.endContainer, root)
  if (!startBlock || !endBlock) return null
  const startView = renderedTextOf(startBlock, getTextNodes)
  const endView = endBlock === startBlock ? startView : renderedTextOf(endBlock, getTextNodes)
  const startText = startView.text
  const endText = endView.text
  const so = offsetInBlock(startBlock, startView, range.startContainer, range.startOffset)
  const eo = offsetInBlock(endBlock, endView, range.endContainer, range.endOffset)
  const first = sentenceBounds(startText, so)
  const last = sentenceBounds(endText, Math.max(0, eo - 1))
  const before = startText.slice(first.start, so)
  const after = eo < last.end ? endText.slice(eo, last.end) : ''
  if (!before.trim() && !after.trim()) return null
  return { before: before.replace(/\n/g, ''), after: after.replace(/\n/g, '') }
}

/** Whether `text` contains more than one word-like segment. */
export function hasMultipleWords(text: string): boolean {
  const seg = segmenter('word')
  if (!seg) return text.trim().split(/\s+/).length > 1
  let n = 0
  for (const s of seg.segment(text)) {
    if (s.isWordLike && ++n > 1) return true
  }
  return false
}

/** Caret boundary point under a viewport coordinate. */
export function caretPointAt(doc: Document, x: number, y: number): [Node, number] | null {
  const d = doc as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }
  if (typeof d.caretPositionFromPoint === 'function') {
    const p = d.caretPositionFromPoint(x, y)
    return p ? [p.offsetNode, p.offset] : null
  }
  if (typeof d.caretRangeFromPoint === 'function') {
    const r = d.caretRangeFromPoint(x, y)
    return r ? [r.startContainer, r.startOffset] : null
  }
  return null
}

export function isMacPlatform(nav: Navigator = navigator): boolean {
  const platform = (nav as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || nav.platform || ''
  return /mac/i.test(platform)
}