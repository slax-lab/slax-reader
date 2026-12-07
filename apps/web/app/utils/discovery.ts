import type { DiscoveryArticle, DiscoveryCollection } from '@slax-reader/contracts/collections'

type Translate = (key: string, params?: Record<string, unknown>) => string

const DAY_MS = 86_400_000
const COVER_COLORS = 8
const SECONDARY_STORIES = 3

export function discoveryUpdatedLabel(t: Translate, lastAddedAt: string, now: number): string {
  const time = Date.parse(lastAddedAt)
  if (!Number.isFinite(time)) return ''
  const days = Math.max(0, Math.floor((now - time) / DAY_MS))
  if (days === 0) return t('page.discovery.updated_today')
  if (days === 1) return t('page.discovery.updated_yesterday')
  return t('page.discovery.updated_days', { days })
}

/** Case-insensitive match against the name, description and preview titles; an empty query matches everything. */
export function matchesDiscoveryQuery(collection: DiscoveryCollection, query: string): boolean {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  const text = [collection.name, collection.description, ...collection.previews.map(preview => preview.title)].join('\n').toLocaleLowerCase()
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

/** A cover is usable when it loaded and is not a thin banner or strip that a cropped frame would turn into blank space. */
export function isUsableCover(image: Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>): boolean {
  const { naturalWidth: width, naturalHeight: height } = image
  if (!width || !height) return false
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
 * Front-page slots prefer articles with a cover; the stream order is otherwise kept.
 */
export function discoveryFrontPage(articles: DiscoveryArticle[]) {
  const lead = articles.find(article => article.cover) ?? articles[0]
  if (!lead) return { lead: undefined, secondary: [] as DiscoveryArticle[], rest: [] as DiscoveryArticle[] }
  const secondary: DiscoveryArticle[] = []
  const collections = new Set([lead.collection_code])
  for (const article of articles) {
    if (secondary.length === SECONDARY_STORIES) break
    if (article === lead || !article.cover || collections.has(article.collection_code)) continue
    collections.add(article.collection_code)
    secondary.push(article)
  }
  const used = new Set([lead, ...secondary])
  return { lead, secondary, rest: articles.filter(article => !used.has(article)) }
}
