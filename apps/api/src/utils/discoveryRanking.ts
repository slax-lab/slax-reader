import { cosineSimilarity, MMR_LAMBDA, mmrSelect } from './recommendationAlgorithms'
import type { DiscoveryArticlePreview } from '@slax-reader/contracts/collections'

const DAY_MS = 86_400_000

export const DISCOVERY_MIN_MEMBERS = 5
export const DISCOVERY_DORMANT_DAYS = 90
export const DISCOVERY_RECENT_DAYS = 30
export const DISCOVERY_PUBLISHED_DAYS = 180
/** Newest readable members shown per Collection: the newest title and the cover card's previews. */
export const DISCOVERY_LATEST = 2
/** Newest members read per Collection, so its stream articles can come with a cover when the newest have none. */
export const DISCOVERY_SCAN = 20
export const DISCOVERY_RECOMMENDED = 4
export const DISCOVERY_STREAM_LIMIT = 24
export const DISCOVERY_STREAM_PER_COLLECTION = 2

const WEEK_DAYS = 7
const FRESHNESS_DAYS = 7
// Below this many subscribers, counts are too small to separate Collections
const POPULARITY_FLOOR = 50
const ARTICLE_RECENCY_DAYS = 14
const INTEREST_THRESHOLD = 0.6
const BASE_WEIGHTS = { activity: 0.5, freshness: 0.3, popularity: 0.2 }
const COLLECTION_AFFINITY_WEIGHT = 0.6
const ARTICLE_RELEVANCE_WEIGHT = 0.65

export function daysBefore(now: number, days: number): Date {
  return new Date(now - days * DAY_MS)
}

function timeOf(value: Date | string | null | undefined): number {
  if (!value) return NaN
  return new Date(value).getTime()
}

export const DISCOVERY_WEEK_DAYS = WEEK_DAYS

/** A stream candidate as stored in the shared pool: its signed preview and what personal ranking reads. */
export interface DiscoveryPoolCandidate {
  article: DiscoveryArticlePreview
  collection_id: number
  /** The article vector identity: the publisher account and the bookmark. */
  user_id: number
  bookmark_id: number
  published_at: string
}

export interface DiscoveryPoolCollection {
  translations?: import('@slax-reader/contracts/collections').CollectionTranslations
  id: number
  code: string
  name: string
  description: string
  avatar: string
  member_count: number
  subscriber_count: number
  week_count: number
  last_added_at: string
  newest_published_at: string
  previews: DiscoveryArticlePreview[]
  candidates: DiscoveryPoolCandidate[]
}

/**
 * Everything about Discover that does not depend on the viewer: the eligible Collections with their signed previews and
 * stream candidates, and the Collection vectors as base64 Float32 arrays by Collection id, or null when unreadable.
 */
export interface DiscoveryPool {
  generated_at: string
  collections: DiscoveryPoolCollection[]
  vectors: Record<string, string> | null
}

export function encodeDiscoveryVectors(vectors: Map<number, number[]>): Record<string, string> {
  return Object.fromEntries([...vectors].map(([id, vector]) => [String(id), Buffer.from(Float32Array.from(vector).buffer).toString('base64')]))
}

export function decodeDiscoveryVectors(encoded: Record<string, string>): Map<number, number[]> {
  return new Map(
    Object.entries(encoded).map(([id, value]) => {
      // A copy starts at offset 0, which a Float32Array view over pooled Buffer memory may not
      const bytes = Uint8Array.from(Buffer.from(value, 'base64'))
      return [Number(id), Array.from(new Float32Array(bytes.buffer))]
    })
  )
}

const SHANGHAI_OFFSET_MS = 8 * 3_600_000

/** Monday 00:00 in Asia/Shanghai, when the weekly count restarts, as the triggers' `sr_collection_week_start()` computes it. */
export function discoveryWeekStart(now: number): number {
  const local = new Date(now + SHANGHAI_OFFSET_MS)
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - ((local.getUTCDay() + 6) % 7)) - SHANGHAI_OFFSET_MS
}

export interface DiscoveryPoolEntry {
  id: number
  member_count: number
  week_count: number
  subscriber_count: number
  last_added_at: Date | string | null
  newest_published_at: Date | string | null
  followed: boolean
}

export function isDiscoveryEligible(entry: DiscoveryPoolEntry, now: number): boolean {
  const lastAdded = timeOf(entry.last_added_at)
  return entry.member_count >= DISCOVERY_MIN_MEMBERS && Number.isFinite(lastAdded) && lastAdded >= daysBefore(now, DISCOVERY_DORMANT_DAYS).getTime()
}

const logScale = (value: number, max: number) => (max > 0 ? Math.log1p(Math.max(0, value)) / Math.log1p(max) : 0)

/** Activity, freshness and subscribers on bounded scales; see the change design. */
export function discoveryBaseScores(entries: DiscoveryPoolEntry[], now: number): Map<number, number> {
  const maxWeek = Math.max(0, ...entries.map(entry => entry.week_count))
  const maxSubscribers = Math.max(POPULARITY_FLOOR, ...entries.map(entry => entry.subscriber_count))
  return new Map(
    entries.map(entry => {
      const ageDays = Math.max(0, (now - timeOf(entry.newest_published_at)) / DAY_MS)
      const freshness = Number.isFinite(ageDays) ? Math.exp(-ageDays / FRESHNESS_DAYS) : 0
      const score =
        BASE_WEIGHTS.activity * logScale(entry.week_count, maxWeek) +
        BASE_WEIGHTS.freshness * freshness +
        BASE_WEIGHTS.popularity * logScale(entry.subscriber_count, maxSubscribers)
      return [entry.id, score]
    })
  )
}

/** Min-max normalization; identical values carry no signal and become 0. */
export function minMax<K>(values: Map<K, number>): Map<K, number> {
  const list = [...values.values()]
  const min = Math.min(...list)
  const max = Math.max(...list)
  return new Map([...values].map(([key, value]) => [key, max > min ? (value - min) / (max - min) : 0]))
}

export function personalizedScores(base: Map<number, number>, preference: number[], vectors: Map<number, number[]>): Map<number, number> {
  const affinity = minMax(new Map([...vectors].filter(([id]) => base.has(id)).map(([id, vector]) => [id, cosineSimilarity(preference, vector)])))
  return new Map([...base].map(([id, score]) => [id, COLLECTION_AFFINITY_WEIGHT * (affinity.get(id) ?? 0) + (1 - COLLECTION_AFFINITY_WEIGHT) * score]))
}

/** Unsubscribed Collections by MMR over the score, then subscribed Collections by score. */
export function orderDiscoveryCollections<T extends { id: number; followed: boolean }>(items: T[], scores: Map<number, number>, vectors: Map<number, number[]> | null): T[] {
  const sorted = [...items].sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) || a.id - b.id)
  const open = sorted.filter(item => !item.followed)
  const followed = sorted.filter(item => item.followed)
  const ordered = vectors
    ? mmrSelect(
        open.map(item => ({ item, sim1: scores.get(item.id) ?? 0, vector: vectors.get(item.id) ?? [] })),
        open.length,
        MMR_LAMBDA
      )
    : open
  return [...ordered, ...followed]
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Decodes HTML character references left in stored titles, including doubly encoded ones such as `&amp;quot;`. */
export function decodeEntities(text: string): string {
  let current = text
  for (let pass = 0; pass < 2 && current.includes('&'); pass++) {
    current = current.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
      if (name[0] === '#') {
        const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
        return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
      }
      return ENTITIES[name.toLowerCase()] ?? match
    })
  }
  return current
}

// Some WeChat snapshots store only the original publication minute (China Standard Time) as their description.
// Sites often put their icon, logo or a badge in og:image; those files say so in their name
const SITE_CHROME_IMAGE = /(?:^|[^a-z])(?:favicon|logo|icon|badge|avatar)s?(?:[^a-z]|$)|\.(?:svg|ico)$/i

/** The cover to show: an `http(s)` image whose file name does not mark it as a site icon, logo or badge; otherwise ''. */
export function discoveryCover(url: string | null | undefined): string {
  if (!url || !/^https?:\/\//i.test(url)) return ''
  try {
    return SITE_CHROME_IMAGE.test(decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '')) ? '' : url
  } catch {
    return ''
  }
}

const WECHAT_MINUTE = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d)$/

// Some feed snapshots begin with "author · 2026-12-07 22:00 北京时间 · site.org " before the summary itself
const FEED_BYLINE = /^[^·\n]{0,60}·\s*\d{4}-\d\d-\d\d \d\d:\d\d 北京时间\s*·\s*\S+\s+/

// The page shows a few lines; a longer description would only grow the response and the anonymous copy
const EXCERPT_CHARS = 400

// Stored descriptions are often cut mid-word; mark the cut instead of ending on a fragment
const SENTENCE_END = /[。！？.!?…」』”"）)]$/

export function discoveryExcerpt(description: string): string {
  const text = decodeEntities((description ?? '').slice(0, EXCERPT_CHARS)).trim()
  if (WECHAT_MINUTE.test(text)) return ''
  const summary = text.replace(FEED_BYLINE, '').trim()
  return summary && !SENTENCE_END.test(summary) ? `${summary}…` : summary
}

/** The stored publication time, or the earlier original minute that a WeChat snapshot kept in its description. */
export function discoveryPublishedAt(description: string, stored: Date | string): Date {
  const storedTime = new Date(stored)
  const minute = (description ?? '').trim().match(WECHAT_MINUTE)
  if (!minute) return storedTime
  const original = new Date(`${minute[1]}T${minute[2]}:00+08:00`)
  return Number.isFinite(original.getTime()) && original.getTime() < storedTime.getTime() ? original : storedTime
}

/** URL identity ignoring tracking parameters and non-route fragments. */
export function articleIdentity(url: string): string {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return url.trim()
  }
  if (!/^#(\/|!)/.test(parsed.hash)) parsed.hash = ''
  for (const key of [...parsed.searchParams.keys()]) {
    if (/^utm_/i.test(key) || /^(gclid|fbclid)$/i.test(key)) parsed.searchParams.delete(key)
  }
  return parsed.href
}

export interface StreamCandidate {
  url: string
  collectionId: number
  publishedAt: Date | string
  vector?: number[]
}

/**
 * Publication order without a preference; otherwise relevance blended with recency. At most two articles per
 * Collection and one per URL.
 */
export function rankDiscoveryArticles<T extends StreamCandidate>(candidates: T[], now: number, preference: number[] | null): Array<{ candidate: T; interest: boolean }> {
  const published = (candidate: T) => timeOf(candidate.publishedAt) || 0
  let ranked: Array<{ candidate: T; score: number; interest: boolean }>
  if (preference) {
    const relevance = minMax(
      new Map(candidates.flatMap((candidate, index) => (candidate.vector ? [[index, cosineSimilarity(preference, candidate.vector)] as [number, number]] : [])))
    )
    ranked = candidates.map((candidate, index) => {
      const rel = relevance.get(index) ?? 0
      const ageDays = Math.max(0, (now - published(candidate)) / DAY_MS)
      return { candidate, score: ARTICLE_RELEVANCE_WEIGHT * rel + (1 - ARTICLE_RELEVANCE_WEIGHT) * Math.exp(-ageDays / ARTICLE_RECENCY_DAYS), interest: rel >= INTEREST_THRESHOLD }
    })
  } else {
    ranked = candidates.map(candidate => ({ candidate, score: published(candidate), interest: false }))
  }
  ranked.sort((a, b) => b.score - a.score || published(b.candidate) - published(a.candidate))
  const perCollection = new Map<number, number>()
  const seen = new Set<string>()
  const output: Array<{ candidate: T; interest: boolean }> = []
  for (const { candidate, interest } of ranked) {
    if (output.length >= DISCOVERY_STREAM_LIMIT) break
    const identity = articleIdentity(candidate.url)
    const used = perCollection.get(candidate.collectionId) ?? 0
    if (seen.has(identity) || used >= DISCOVERY_STREAM_PER_COLLECTION) continue
    seen.add(identity)
    perCollection.set(candidate.collectionId, used + 1)
    output.push({ candidate, interest })
  }
  return output
}
