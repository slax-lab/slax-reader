/**
 * Sentence-level helpers for the Web article selection.
 *
 * Offsets are measured over a block element's text nodes, using the same traversal the mark
 * renderer uses, so sentence boundaries stay consistent with mark offsets.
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

/** Text offset of the boundary point (node, offset) within `block`. */
export function offsetInBlock(block: HTMLElement, node: Node, offset: number, getTextNodes: GetTextNodes): number {
  const nodes = getTextNodes(block)
  if (node.nodeType === Node.TEXT_NODE) {
    let acc = 0
    for (const t of nodes) {
      if (t === node) return acc + Math.min(offset, t.textContent?.length ?? 0)
      acc += t.textContent?.length ?? 0
    }
    return acc
  }
  const point = block.ownerDocument.createRange()
  point.setStart(node, offset)
  let acc = 0
  for (const t of nodes) {
    const len = t.textContent?.length ?? 0
    if (point.comparePoint(t, len) >= 0) break
    acc += len
  }
  return acc
}

/** Boundary point at text offset `index` within `block`. */
export function pointInBlock(block: HTMLElement, index: number, getTextNodes: GetTextNodes): [Node, number] {
  const nodes = getTextNodes(block)
  let acc = 0
  for (const t of nodes) {
    const len = t.textContent?.length ?? 0
    if (index <= acc + len) return [t, index - acc]
    acc += len
  }
  const last = nodes[nodes.length - 1]
  return last ? [last, last.textContent?.length ?? 0] : [block, block.childNodes.length]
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
  const text = getTextNodes(block).map(t => t.textContent ?? '').join('')
  if (!text.trim()) return null
  const { start, end } = sentenceBounds(text, offsetInBlock(block, node, offset, getTextNodes))
  if (end <= start) return null
  const range = block.ownerDocument.createRange()
  range.setStart(...pointInBlock(block, start, getTextNodes))
  range.setEnd(...pointInBlock(block, end, getTextNodes))
  return range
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
  const textOf = (block: HTMLElement) => getTextNodes(block).map(t => t.textContent ?? '').join('')
  const startText = textOf(startBlock)
  const endText = endBlock === startBlock ? startText : textOf(endBlock)
  const so = offsetInBlock(startBlock, range.startContainer, range.startOffset, getTextNodes)
  const eo = offsetInBlock(endBlock, range.endContainer, range.endOffset, getTextNodes)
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
