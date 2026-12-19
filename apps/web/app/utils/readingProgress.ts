// Reading progress shared by the reading-position store (Inbox Continue reading) and the reader's article info card.
// Both surfaces must use this one definition so they show the same number for the same position.

/** Fixed top bar height for the current width (snapshot header on desktop, mobile header at 768px and below). */
export function getReaderHeaderOffset(): number {
  const root = getComputedStyle(document.documentElement)
  const varName = window.innerWidth <= 768 ? '--slax-header-h-mobile' : '--slax-header-h-snapshot'
  const px = parseFloat(root.getPropertyValue(varName))
  return Number.isFinite(px) ? px : 56
}

/** Fraction of the page scrolled, 0 to 1: scrollY / (scrollHeight - viewport height). */
export function pageReadFraction(scrollY: number, scrollHeight: number, viewportHeight: number): number {
  const max = Math.max(0, scrollHeight - viewportHeight)
  return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0
}

export function currentPageReadFraction(): number {
  return pageReadFraction(window.scrollY, document.documentElement.scrollHeight, window.innerHeight)
}

/** Index of the last heading whose top is at or above the reading line, or -1 before the first heading. */
export function currentHeadingIndex(headingTops: number[], readingLine: number): number {
  let index = -1
  for (let i = 0; i < headingTops.length; i++) {
    if (headingTops[i]! <= readingLine) index = i
    else break
  }
  return index
}
