import { snapshotTranslationTargets } from '@slax-reader/contracts/bookmark-translation'

const proseContainer = 'article,aside,blockquote,dd,div,dt,figcaption,li,main,section'
const paragraphOrHeading = 'p,h1,h2,h3,h4,h5,h6'
// The original reader may replace a video with an unsupported-video element.
const videoBoundary = 'video,unsupported-video'
const inlineVideoContainer = 'a,b,del,em,i,mark,s,small,span,strong,sub,sup,u'
const structuralBoundary = `${proseContainer},${paragraphOrHeading},details,dl,figure,footer,form,header,hr,nav,ol,pre,summary,table,ul`
const blockBoundary = `${structuralBoundary},${videoBoundary}`
const nonProse = `pre,table,svg,math,script,noscript,style,template,form,iframe,audio,${videoBoundary},[hidden],[aria-hidden="true"]`
const runBoundary = `${blockBoundary},${nonProse}`

export function snapshotTranslationLeafBlocks(root: HTMLElement) {
  return snapshotTranslationTargets(root).filter(block =>
    !block.querySelector(block.matches(proseContainer) ? blockBoundary : videoBoundary)
  )
}

export function snapshotTranslationInlineRanges(root: HTMLElement, leafBlocks: readonly Element[]) {
  const leaves = new Set(leafBlocks)
  const ranges: Range[] = []
  for (const parent of root.querySelectorAll(`${proseContainer},${paragraphOrHeading}`)) {
    if (leaves.has(parent) || parent.closest(`code,${nonProse}`)) continue
    if (!parent.matches(proseContainer) && !parent.querySelector(videoBoundary)) continue
    let first: Node | undefined
    let last: Node | undefined
    const flush = () => {
      if (first && last) {
        const range = root.ownerDocument.createRange()
        range.setStartBefore(first)
        range.setEndAfter(last)
        if (range.toString().trim()) ranges.push(range)
      }
      first = last = undefined
    }
    const visit = (child: Node) => {
      if (child instanceof Element) {
        // The original reader's placeholder has no video fallback subtree.
        if (child.matches(runBoundary) || Array.from(child.querySelectorAll(structuralBoundary)).some(block => !block.closest(videoBoundary))) {
          flush()
          return
        }
        if (child.querySelector(videoBoundary)) {
          // Only descend into inline formatting. Nested prose has its own container.
          if (child.matches(inlineVideoContainer)) child.childNodes.forEach(visit)
          else flush()
          return
        }
      }
      first ??= child
      last = child
    }
    parent.childNodes.forEach(visit)
    flush()
  }
  return ranges
}
