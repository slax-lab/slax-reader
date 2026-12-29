import { SNAPSHOT_TRANSLATION_MAX_CHARS, SNAPSHOT_TRANSLATION_MAX_MARKERS, snapshotTranslationTargets } from '@slax-reader/contracts/bookmark-translation'

const proseContainer = 'article,aside,blockquote,dd,div,dt,figcaption,li,main,section'
const paragraphOrHeading = 'p,h1,h2,h3,h4,h5,h6'
// The original reader may replace a video with an unsupported-video element.
const videoBoundary = 'video,unsupported-video'
const inlineFormatting = 'a,b,del,em,i,mark,s,small,span,strong,sub,sup,u'
const structuralBoundary = `${proseContainer},${paragraphOrHeading},details,dl,figure,footer,form,header,hr,nav,ol,pre,summary,table,ul`
const blockBoundary = `${structuralBoundary},${videoBoundary}`
const nonProse = `pre,table,svg,math,script,noscript,style,template,form,iframe,audio,${videoBoundary},[hidden],[aria-hidden="true"]`
const runBoundary = `${blockBoundary},${nonProse}`
const sourceTextBoundary = `${videoBoundary},.translation-output`

export function isSnapshotVideoFallback(element: Element) {
  return Boolean(element.closest(videoBoundary))
}

export function groupSnapshotImages(root: Element) {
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

export function snapshotTranslationTextWalker(root: Node, excludeOutput = false) {
  const boundary = excludeOutput ? sourceTextBoundary : videoBoundary
  return root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element) return node.matches(boundary) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP
      return NodeFilter.FILTER_ACCEPT
    }
  })
}

export function snapshotTranslationSourceText(source: Element | Range, excludeOutput = false) {
  const range = source instanceof Element ? undefined : source
  const root = source instanceof Element ? source : source.commonAncestorContainer
  if (!(root instanceof Element) || !root.querySelector(excludeOutput ? sourceTextBoundary : videoBoundary)) {
    return source instanceof Element ? source.textContent ?? '' : source.toString()
  }
  // A code block or table cell can contain both a video and annotated text.
  const walker = snapshotTranslationTextWalker(root, excludeOutput)
  let text = ''
  for (let child = walker.nextNode(); child; child = walker.nextNode()) {
    const node = child as Text
    if (range && !range.intersectsNode(node)) continue
    const start = range?.startContainer === node ? range.startOffset : 0
    const end = range?.endContainer === node ? range.endOffset : node.length
    text += node.data.slice(start, end)
  }
  return text
}

export function snapshotTranslationLeafBlocks(root: HTMLElement) {
  return snapshotTranslationTargets(root).filter(block =>
    !block.querySelector(block.matches(proseContainer) ? blockBoundary : videoBoundary)
  )
}

export function fitsSnapshotTranslationUnit(source: string, markerCount: number) {
  return source.length <= SNAPSHOT_TRANSLATION_MAX_CHARS && markerCount <= SNAPSHOT_TRANSLATION_MAX_MARKERS
}

export function snapshotTranslationBlankLineRanges(block: Element) {
  const breaks: { first: Element; last: Element }[] = []
  const continued = new Set<Element>()
  const space = /^[\t\n\f\r ]*$/
  const ignorable = (node: Node) => node.nodeType === Node.COMMENT_NODE ||
    (node.nodeType === Node.TEXT_NODE && space.test(node.textContent ?? ''))
  const visibleBreak = (node: Element) => node.matches('br:not([hidden],[aria-hidden="true"])') &&
    (!(node instanceof HTMLElement) || node.style.display !== 'none')
  for (const first of block.querySelectorAll('br')) {
    if (continued.has(first) || !visibleBreak(first)) continue
    let allowed = true
    for (let parent = first.parentElement; parent; parent = parent.parentElement) {
      if (parent.matches(`a,code,kbd,samp,${nonProse}`) ||
        (parent instanceof HTMLElement && (parent.style.display === 'none' || /^(?:pre|break-spaces)/.test(parent.style.whiteSpace)))) {
        allowed = false
        break
      }
      if (parent === block) break
    }
    if (!allowed) continue
    let last: Element = first
    for (let next = first.nextSibling; next; next = next.nextSibling) {
      if (ignorable(next)) continue
      if (!(next instanceof Element) || !visibleBreak(next)) break
      last = next
      continued.add(next)
    }
    if (last !== first) breaks.push({ first, last })
  }
  if (!breaks.length) return []

  const ranges: Range[] = []
  for (let index = 0; index <= breaks.length; index++) {
    const range = block.ownerDocument.createRange()
    range.selectNodeContents(block)
    const previous = breaks[index - 1]
    const next = breaks[index]
    if (previous) range.setStartAfter(previous.last)
    if (next) range.setEndBefore(next.first)
    if (!previous) {
      // An image line may leave one break at the start of the adjacent run.
      for (let child = block.firstChild; child && child !== next?.first; child = child.nextSibling) {
        if (!ignorable(child) && (!(child instanceof Element) || !visibleBreak(child))) break
        range.setStartAfter(child)
      }
    }
    if (!next) {
      for (let child = block.lastChild; child && child !== previous?.last; child = child.previousSibling) {
        if (!ignorable(child) && (!(child instanceof Element) || !visibleBreak(child))) break
        range.setEndBefore(child)
      }
    }
    if (range.toString().trim()) ranges.push(range)
  }
  return ranges
}

export function snapshotTranslationRunOffsets(paragraph: Element, ranges: Range[]) {
  let previousEnd = 0
  return ranges.map((range, index) => {
    const previous = ranges[index - 1]
    const gap = range.cloneRange()
    gap.setStart(previous?.endContainer ?? paragraph, previous?.endOffset ?? 0)
    gap.setEnd(range.startContainer, range.startOffset)
    const start = previousEnd + snapshotTranslationSourceText(gap, true).length
    const end = start + snapshotTranslationSourceText(range, true).length
    previousEnd = end
    return { range, start, end }
  })
}

export function snapshotTranslationSourceRange(paragraph: Element, start: number, end: number) {
  const walker = snapshotTranslationTextWalker(paragraph, true)
  const range = paragraph.ownerDocument.createRange()
  let offset = 0
  let started = false
  for (let child = walker.nextNode(); child; child = walker.nextNode()) {
    const next = offset + (child as Text).length
    if (!started && start < next) {
      range.setStart(child, start - offset)
      started = true
    }
    if (started && end <= next) {
      range.setEnd(child, end - offset)
      return range
    }
    offset = next
  }
}

function standaloneImageBoundaries(paragraph: Element) {
  const boundaries = new Map<Element, 'image-line' | 'source-break' | 'wrapper'>()
  if (!paragraph.querySelector('img') || !paragraph.textContent?.trim()) return boundaries

  let images: Element[] = []
  const precedingBreaks: Element[] = []
  let hasOtherContent = false
  const markBoundary = (boundary: Element, kind: 'image-line' | 'source-break') => {
    if (boundaries.has(boundary)) return
    boundaries.set(boundary, kind)
    for (let wrapper = boundary.parentElement!; wrapper !== paragraph; wrapper = wrapper.parentElement!) {
      boundaries.set(wrapper, 'wrapper')
    }
  }
  const endLine = (lineBreak?: Element) => {
    if (images.length && !hasOtherContent) {
      for (const preceding of precedingBreaks) markBoundary(preceding, 'source-break')
      for (const image of images) markBoundary(image, 'image-line')
      if (lineBreak) markBoundary(lineBreak, 'image-line')
    }
    if (images.length || hasOtherContent) precedingBreaks.length = 0
    if (lineBreak) precedingBreaks.push(lineBreak)
    images = []
    hasOtherContent = false
  }
  const visit = (node: Node) => {
    if (node instanceof Element) {
      if (node.matches(nonProse)) hasOtherContent = true
      else if (node.matches('br')) endLine(node)
      else if (node.matches('img,picture')) images.push(node)
      else if (node.matches(inlineFormatting)) node.childNodes.forEach(visit)
      else hasOtherContent = true
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      hasOtherContent = true
    }
  }
  paragraph.childNodes.forEach(visit)
  endLine()
  return boundaries
}

export function snapshotTranslationInlineRanges(
  root: HTMLElement,
  leafBlocks: readonly Element[],
  { splitImages = false }: { splitImages?: boolean } = {}
) {
  const leaves = new Set(leafBlocks)
  const ranges: { range: Range; imageParent?: Element; sourceBreaks: Element[] }[] = []
  for (const parent of root.querySelectorAll(`${proseContainer},${paragraphOrHeading}`)) {
    if (parent.closest(`code,${nonProse}`)) continue
    const leaf = leaves.has(parent)
    const images = splitImages && leaf && parent.matches(paragraphOrHeading) ? standaloneImageBoundaries(parent) : undefined
    const imageParent = images?.size ? parent : undefined
    if (!imageParent && (leaf || (!parent.matches(proseContainer) && !parent.querySelector(videoBoundary)))) continue
    let first: Node | undefined
    let last: Node | undefined
    let sourceBreaks: Element[] = []
    const flush = () => {
      if (first && last) {
        const range = root.ownerDocument.createRange()
        range.setStartBefore(first)
        range.setEndAfter(last)
        if (range.toString().trim()) ranges.push({ range, imageParent, sourceBreaks })
      }
      first = last = undefined
      sourceBreaks = []
    }
    const visit = (child: Node) => {
      if (child instanceof Element) {
        const boundary = images?.get(child)
        if (child.matches(runBoundary) || boundary === 'image-line') {
          flush()
          return
        }
        if (boundary === 'wrapper' || child.querySelector(videoBoundary)) {
          // Descend through inline wrappers to stop at each actual media boundary.
          if (child.matches(inlineFormatting)) child.childNodes.forEach(visit)
          else flush()
          return
        }
        if (child.querySelector(structuralBoundary)) {
          flush()
          return
        }
        if (boundary === 'source-break') sourceBreaks.push(child)
      }
      first ??= child
      last = child
    }
    parent.childNodes.forEach(visit)
    flush()
  }
  return ranges
}
