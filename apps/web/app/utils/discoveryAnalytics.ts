export type DiscoverySection = 'lead' | 'secondary' | 'strip' | 'wall' | 'suggest'
export type DiscoveryArticlePlacement = 'lead' | 'secondary' | 'strip' | 'panel'
export type DiscoveryCollectionPlacement = 'lead' | 'secondary' | 'strip' | 'wall'

export const DISCOVERY_SCROLL_DEPTHS = [25, 50, 75, 100] as const
const ENTRY_VALUE_LIMIT = 64

/** Where the visit came from: the referrer's host and the campaign parameters, never full URLs. */
export function discoveryEntry(href: string, referrer: string): Record<string, string> {
  const entry: Record<string, string> = {}
  try {
    if (referrer) entry.referrer_host = new URL(referrer).hostname.slice(0, ENTRY_VALUE_LIMIT)
  } catch {}
  try {
    const params = new URL(href).searchParams
    for (const name of ['utm_source', 'utm_medium', 'utm_campaign']) {
      const value = params.get(name)?.trim()
      if (value) entry[name] = value.slice(0, ENTRY_VALUE_LIMIT)
    }
  } catch {}
  return entry
}

/** The 25, 50, 75 and 100 percent marks reached by the bottom of the viewport; 100 allows for sub-pixel rounding. */
export function reachedScrollDepths(scrolledBottom: number, pageHeight: number): number[] {
  if (pageHeight <= 0) return []
  const percent = (scrolledBottom / pageHeight) * 100
  return DISCOVERY_SCROLL_DEPTHS.filter(depth => percent >= (depth === 100 ? 99 : depth))
}

/** The position of the furthest strip item entirely inside the visible part of the strip, or -1. */
export function furthestVisiblePosition(items: ReadonlyArray<{ left: number; width: number }>, scrollLeft: number, viewWidth: number): number {
  let furthest = -1
  items.forEach((item, position) => {
    if (item.left >= scrollLeft - 1 && item.left + item.width <= scrollLeft + viewWidth + 1) furthest = position
  })
  return furthest
}
