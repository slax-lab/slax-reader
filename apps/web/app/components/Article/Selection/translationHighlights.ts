import { snapshotTranslationTargets } from '@slax-reader/contracts/bookmark-translation'

const highlightSelector = '[data-translation-mark]'

interface Highlight {
  id: string
  start: number
  end: number
  comment: boolean
}

interface HighlightProjection {
  rows: WeakMap<Element, string>
  marks: WeakMap<Element, string>
}

function groupBlocks(root: HTMLElement, textOf: (block: Element) => string | null | undefined) {
  const groups = new Map<string, Element[]>()
  for (const block of snapshotTranslationTargets(root)) {
    const text = textOf(block)
    if (!text) continue
    const key = `${block.localName}:${text}`
    const group = groups.get(key)
    if (group) group.push(block)
    else groups.set(key, [block])
  }
  return groups
}

function highlightsIn(block: Element): Highlight[] {
  const prefix = block.ownerDocument.createRange()
  prefix.selectNodeContents(block)
  return Array.from(block.querySelectorAll<HTMLElement>('slax-mark[data-uuid]')).flatMap(mark => {
    const id = mark.dataset.uuid
    const text = mark.textContent
    if (!id || id === '0' || !text) return []
    prefix.setEndBefore(mark)
    const start = prefix.toString().length
    return [{ id, start, end: start + text.length, comment: mark.classList.contains('slax-mk-comment') }]
  })
}

function drawHighlight(row: Element, { id, start, end, comment }: Highlight, label: string, projectedMarks: HighlightProjection['marks']) {
  const doc = row.ownerDocument
  const walker = doc.createTreeWalker(row, NodeFilter.SHOW_TEXT)
  const slices: { node: Text; from: number; to: number }[] = []
  let offset = 0
  for (let child = walker.nextNode(); child; child = walker.nextNode()) {
    const node = child as Text
    const next = offset + node.length
    if (offset < end && next > start) slices.push({ node, from: Math.max(0, start - offset), to: Math.min(node.length, end - offset) })
    offset = next
  }
  for (const [index, { node, from, to }] of slices.entries()) {
    const mark = doc.createElement('span')
    mark.dataset.translationMark = id
    projectedMarks.set(mark, id)
    mark.classList.add('translation-mark', comment ? 'slax-mk-comment' : 'slax-mk-stroke')
    mark.tabIndex = index === 0 ? 0 : -1
    mark.setAttribute('role', 'button')
    mark.setAttribute('aria-label', label)
    const range = doc.createRange()
    range.setStart(node, from)
    range.setEnd(node, to)
    range.surroundContents(mark)
  }
}

export function clearTranslationHighlights(root: Pick<ParentNode, 'querySelectorAll'>, projectedMarks: HighlightProjection['marks']) {
  for (const mark of root.querySelectorAll(highlightSelector)) {
    if (projectedMarks.has(mark)) mark.replaceWith(...mark.childNodes)
  }
}

export function projectTranslationHighlights(
  original: HTMLElement,
  translated: HTMLElement,
  sourceText: WeakMap<Element, string>,
  projection: HighlightProjection,
  label: string
) {
  const originals = groupBlocks(original, block => block.textContent)
  const translations = groupBlocks(translated, block => sourceText.get(block))
  for (const [key, blocks] of translations) {
    const source = originals.get(key)
    for (const [index, block] of blocks.entries()) {
      const sourceCopy = block.querySelector<HTMLElement>(':scope > .translation-source')
      const row = sourceCopy ?? (block.querySelector(':scope > [data-translation-text]') ? undefined : block)
      if (!row) continue
      // Equal text and occurrence counts keep repeated paragraphs from borrowing another mark.
      const matches = source?.length === blocks.length ? highlightsIn(source[index]!) : []
      const signature = JSON.stringify(matches)
      if (projection.rows.get(row) === signature) continue
      projection.rows.set(row, signature)
      clearTranslationHighlights(row, projection.marks)
      row.normalize()
      for (const match of matches) drawHighlight(row, match, label, projection.marks)
    }
  }
}

export function translationHighlightNodes(root: HTMLElement, id: string, projectedMarks: HighlightProjection['marks']) {
  return [...root.querySelectorAll<HTMLElement>(highlightSelector)].filter(mark => projectedMarks.get(mark) === id)
}
