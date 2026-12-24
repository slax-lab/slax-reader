import { isSnapshotVideoFallback, snapshotTranslationInlineRanges, snapshotTranslationLeafBlocks, snapshotTranslationSourceText, snapshotTranslationTextWalker } from '../snapshotTranslationBlocks'

const highlightSelector = '[data-translation-mark]'
const tableAnnotationBlock = 'td,th,caption'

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

export function translationAnnotationBlocks(root: HTMLElement, inlineBlocks: readonly Element[] = []): Element[] {
  // A cell also covers its nested blocks, so each mark is projected once.
  const originalOnly = [...root.querySelectorAll(`pre,${tableAnnotationBlock}`)]
    .filter(block => !isSnapshotVideoFallback(block) && !block.parentElement?.closest(tableAnnotationBlock))
  return [...snapshotTranslationLeafBlocks(root), ...originalOnly, ...inlineBlocks]
}

export function sourceAnnotationBlocks(root: HTMLElement) {
  const elements = translationAnnotationBlocks(root)
  const blocks = elements.map(block => {
    const range = root.ownerDocument.createRange()
    range.selectNodeContents(block)
    return { tag: block.localName, range }
  })
  for (const { range } of snapshotTranslationInlineRanges(root, elements)) {
    blocks.push({ tag: 'span', range })
  }
  return blocks
}

function groupBlocks<T>(blocks: T[], keyOf: (block: T) => string | undefined) {
  const groups = new Map<string, T[]>()
  for (const block of blocks) {
    const key = keyOf(block)
    if (!key) continue
    const group = groups.get(key)
    if (group) group.push(block)
    else groups.set(key, [block])
  }
  return groups
}

function highlightsIn(range: Range): Highlight[] {
  const block = range.commonAncestorContainer as Element
  const prefix = range.cloneRange()
  return Array.from(block.querySelectorAll<HTMLElement>('slax-mark[data-uuid]')).flatMap(mark => {
    const id = mark.dataset.uuid
    const text = mark.textContent
    if (!id || id === '0' || !text || !range.intersectsNode(mark) || isSnapshotVideoFallback(mark)) return []
    prefix.setEndBefore(mark)
    const start = snapshotTranslationSourceText(prefix).length
    return [{ id, start, end: start + text.length, comment: mark.classList.contains('slax-mk-comment') }]
  })
}

function createMark(document: Document, tag: 'span' | 'slax-mark', id: string, label: string, projectedMarks: HighlightProjection['marks']) {
  const mark = document.createElement(tag)
  mark.dataset.translationMark = id
  projectedMarks.set(mark, id)
  mark.tabIndex = 0
  mark.setAttribute('role', 'button')
  mark.setAttribute('aria-label', label)
  return mark
}

function groupImages(root: HTMLElement) {
  const groups = new Map<string, HTMLImageElement[]>()
  for (const image of root.querySelectorAll<HTMLImageElement>('img[src]')) {
    if (image.closest('[data-translation-text]') || isSnapshotVideoFallback(image)) continue
    const key = image.getAttribute('src')!
    const group = groups.get(key)
    if (group) group.push(image)
    else groups.set(key, [image])
  }
  return groups
}

function projectImageMarks(original: HTMLElement, translated: HTMLElement, label: string, projectedMarks: HighlightProjection['marks']) {
  const originalImages = groupImages(original)
  const translationImages = groupImages(translated)
  const classes = ['slax-mk-stroke', 'slax-mk-comment', 'slax-mk-self-stroke']
  for (const [key, images] of translationImages) {
    const source = originalImages.get(key)
    for (const [index, image] of images.entries()) {
      const parent = image.parentElement!
      const added = projectedMarks.has(parent)
      const sourceParent = source?.length === images.length ? source[index]!.parentElement : null
      const id = sourceParent?.matches('slax-mark[data-uuid]') && sourceParent.dataset.uuid
      if (!sourceParent || !id || id === '0') {
        if (added) parent.replaceWith(image)
        continue
      }

      const mark = added ? parent : createMark(image.ownerDocument, 'slax-mark', id, label, projectedMarks)
      for (const name of classes) mark.classList.toggle(name, sourceParent.classList.contains(name))
      if (added) {
        mark.dataset.translationMark = id
        projectedMarks.set(mark, id)
      } else {
        image.replaceWith(mark)
        mark.appendChild(image)
      }
    }
  }
}

function drawHighlight(row: Element, { id, start, end, comment }: Highlight, label: string, projectedMarks: HighlightProjection['marks']) {
  const doc = row.ownerDocument
  const walker = snapshotTranslationTextWalker(row, true)
  const slices: { node: Text; from: number; to: number }[] = []
  let offset = 0
  for (let child = walker.nextNode(); child; child = walker.nextNode()) {
    const node = child as Text
    const next = offset + node.length
    if (offset < end && next > start) slices.push({ node, from: Math.max(0, start - offset), to: Math.min(node.length, end - offset) })
    offset = next
  }
  for (const [index, { node, from, to }] of slices.entries()) {
    const mark = createMark(doc, 'span', id, label, projectedMarks)
    mark.classList.add('translation-mark', comment ? 'slax-mk-comment' : 'slax-mk-stroke')
    mark.tabIndex = index === 0 ? 0 : -1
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
  inlineBlocks: readonly Element[],
  sourceText: WeakMap<Element, string>,
  projection: HighlightProjection,
  label: string
) {
  const originals = groupBlocks(sourceAnnotationBlocks(original), ({ tag, range }) => {
    const text = snapshotTranslationSourceText(range)
    return text ? `${tag}:${text}` : undefined
  })
  const translations = groupBlocks(translationAnnotationBlocks(translated, inlineBlocks), block => {
    const text = sourceText.get(block)
    return text ? `${block.localName}:${text}` : undefined
  })
  for (const [key, blocks] of translations) {
    const source = originals.get(key)
    for (const [index, block] of blocks.entries()) {
      const sourceCopy = block.querySelector<HTMLElement>(':scope > .translation-source')
      const row = sourceCopy ?? (block.querySelector(':scope > [data-translation-text]') ? undefined : block)
      if (!row) continue
      // Equal text and occurrence counts keep repeated paragraphs from borrowing another mark.
      const matches = source?.length === blocks.length ? highlightsIn(source[index]!.range) : []
      const signature = JSON.stringify(matches)
      if (projection.rows.get(row) === signature) continue
      projection.rows.set(row, signature)
      clearTranslationHighlights(row, projection.marks)
      row.normalize()
      for (const match of matches) drawHighlight(row, match, label, projection.marks)
    }
  }
  projectImageMarks(original, translated, label, projection.marks)
}

export function translationHighlightNodes(root: HTMLElement, id: string, projectedMarks: HighlightProjection['marks']) {
  return [...root.querySelectorAll<HTMLElement>(highlightSelector)].filter(mark => projectedMarks.get(mark) === id)
}
