import { snapshotTranslationTargets } from '@slax-reader/contracts/bookmark-translation'

const proseContainer = 'article,aside,blockquote,dd,div,dt,figcaption,li,main,section'
const paragraphOrHeading = 'p,h1,h2,h3,h4,h5,h6'
// The original reader may replace a video with an unsupported-video element.
const videoBoundary = 'video,unsupported-video'
const blockBoundary = `${proseContainer},${paragraphOrHeading},details,dl,figure,footer,form,header,hr,nav,ol,pre,summary,table,ul,${videoBoundary}`
const nonProse = `pre,table,svg,math,script,noscript,style,template,form,iframe,audio,${videoBoundary},[hidden],[aria-hidden="true"]`
const runBoundary = `${blockBoundary},${nonProse}`

export function snapshotTranslationLeafBlocks(root: HTMLElement) {
  return snapshotTranslationTargets(root).filter(block =>
    !block.querySelector(block.matches(proseContainer) ? blockBoundary : videoBoundary)
  )
}

export function snapshotTranslationInlineRuns(root: HTMLElement, leafBlocks: readonly Element[]) {
  const leaves = new Set(leafBlocks)
  const runs: Node[][] = []
  for (const parent of root.querySelectorAll(`${proseContainer},${paragraphOrHeading}`)) {
    if (leaves.has(parent) || parent.closest(`code,${nonProse}`)) continue
    if (!parent.matches(proseContainer) && !parent.querySelector(videoBoundary)) continue
    let run: Node[] = []
    const flush = () => {
      if (run.some(node => node.nodeType !== Node.COMMENT_NODE && node.textContent?.trim())) runs.push(run)
      run = []
    }
    for (const child of parent.childNodes) {
      if (child instanceof Element && (child.matches(runBoundary) || child.querySelector(blockBoundary))) flush()
      else run.push(child)
    }
    flush()
  }
  return runs
}
