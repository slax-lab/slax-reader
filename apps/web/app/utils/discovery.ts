import type { DiscoveryArticle, DiscoveryCollection } from '@slax-reader/contracts/collections'

type Translate = (key: string, params?: Record<string, unknown>) => string

const DAY_MS = 86_400_000
const COVER_COLORS = 8
const SECONDARY_STORIES = 3

/**
 * 今天 / 昨天 / N 天前 by calendar day in the reader's time zone. That zone is only known in the browser, so callers pass
 * 0 for `now` until the page has mounted, which renders no label.
 */
export function discoveryUpdatedLabel(t: Translate, addedAt: string | undefined, now: number): string {
  const time = Date.parse(addedAt ?? '')
  if (!now || !Number.isFinite(time)) return ''
  const day = (value: number) => {
    const date = new Date(value)
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  }
  const days = Math.max(0, Math.round((day(now) - day(time)) / DAY_MS))
  if (days === 0) return t('page.discovery.updated_today')
  if (days === 1) return t('page.discovery.updated_yesterday')
  return t('page.discovery.updated_days', { days })
}

/** Case-insensitive match against the name, description and preview titles; an empty query matches everything. */
export function matchesDiscoveryQuery(collection: DiscoveryCollection, query: string): boolean {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  const text = [collection.name, collection.description, ...Object.values(collection.translations?.display_name ?? {}), ...Object.values(collection.translations?.description ?? {}),
    ...collection.previews.flatMap(preview => [preview.title, ...Object.values(preview.title_translations ?? {})])].join('\n').toLocaleLowerCase()
  return terms.every(term => text.includes(term))
}

export function discoveryArticleSource(article: Pick<DiscoveryArticle, 'site_name' | 'url'>): string {
  if (article.site_name.trim()) return article.site_name.trim()
  try {
    return new URL(article.url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const MAX_COVER_RATIO = 3
// Smaller images are site icons or thumbnails that turn blurry when stretched over a card
const MIN_COVER_WIDTH = 400
const MIN_COVER_HEIGHT = 200

/** A cover is usable when it loaded at least 400×200 and is not a thin banner or strip that a cropped frame would turn into blank space. */
export function isUsableCover(image: Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>): boolean {
  const { naturalWidth: width, naturalHeight: height } = image
  if (width < MIN_COVER_WIDTH || height < MIN_COVER_HEIGHT) return false
  const ratio = width / height
  return ratio <= MAX_COVER_RATIO && ratio >= 1 / MAX_COVER_RATIO
}

/** One stable cover color per Collection code, drawn from the Discover palette tokens. */
export function discoveryCoverColor(code: string): string {
  let hash = 0
  for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return `var(--slax-discovery-cover-${hash % COVER_COLORS})`
}

/** The first character of a Collection name, upper-cased for Latin names. */
export function discoveryMark(name: string): string {
  const first = [...name.trim()][0] ?? ''
  return /[a-z]/i.test(first) ? first.toUpperCase() : first
}

/**
 * Splits the ranked stream into the front-page lead, up to three secondary stories from other Collections, and the rest.
 * Front-page slots take articles with a cover that has not failed in the browser; the stream order is otherwise kept.
 */
export function discoveryFrontPage(articles: DiscoveryArticle[], failedCovers: ReadonlySet<string> = new Set()) {
  const pictured = (article: DiscoveryArticle) => !!article.cover && !failedCovers.has(article.cover)
  const lead = articles.find(pictured) ?? articles[0]
  if (!lead) return { lead: undefined, secondary: [] as DiscoveryArticle[], rest: [] as DiscoveryArticle[] }
  const secondary: DiscoveryArticle[] = []
  const collections = new Set([lead.collection_code])
  for (const article of articles) {
    if (secondary.length === SECONDARY_STORIES) break
    if (article === lead || !pictured(article) || collections.has(article.collection_code)) continue
    collections.add(article.collection_code)
    secondary.push(article)
  }
  const used = new Set([lead, ...secondary])
  return { lead, secondary, rest: articles.filter(article => !used.has(article)) }
}
