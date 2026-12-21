import { collectionCopy, headlineCopy, headlineSource } from '@/utils/publisherCopy'
import { compareDiscoveryMembers, TRACE_MEMBER_WINDOW } from '../utils/discoveryRankTrace'
import { inject, injectable } from '../decorators/di'
import { ContentRecommendationRepo, type ArticleRecommendationRow } from '../infra/repository/dbContentRecommendation'
import { VectorMaintenanceService } from './vectorMaintenance'
import { articleVectorId, type PreferenceKind } from '../utils/vectorMaintenanceTypes'
import { cosineSimilarity, MMR_CANDIDATES, MMR_LAMBDA, mmrSelect, NATIVE_TOP_K, PREVIEW_MEMBERS } from '../utils/recommendationAlgorithms'
import {
  daysBefore,
  decodeDiscoveryVectors,
  decodeEntities,
  discoveryCover,
  discoveryExcerpt,
  discoveryWeekStart,
  discoveryPublishedAt,
  DISCOVERY_LATEST,
  DISCOVERY_PUBLISHED_DAYS,
  DISCOVERY_RECENT_DAYS,
  DISCOVERY_RECOMMENDED,
  DISCOVERY_SCAN,
  DISCOVERY_STREAM_PER_COLLECTION,
  discoveryBaseScores,
  encodeDiscoveryVectors,
  isDiscoveryEligible,
  orderDiscoveryCollections,
  personalizedScores,
  rankDiscoveryArticles,
  type DiscoveryPool
} from '../utils/discoveryRanking'
import type { CollectionDiscovery, DiscoveryArticlePreview } from '@slax-reader/contracts/collections'
import type { DiscoveryRow } from '../infra/repository/dbContentRecommendation'

export interface ArticleRecommendationPreview {
  id: number
  sourceUserId: number
  bookmarkUuid: string
  title: string
  url: string
  collectionId: number
}

export interface ArticleRecommendation extends ArticleRecommendationPreview {
  score: number
}

export interface CollectionRecommendation {
  id: number
  code: string
  name: string
  description: string
  score: number
  articles: ArticleRecommendationPreview[]
}

export interface RecommendationResult<T> {
  items: T[]
  preferenceKind: PreferenceKind
  reason?: 'cold_start' | 'no_public_candidates'
}

// When the member joined the Collection; a republished member keeps its original star
const addedAt = (member: DiscoveryRow) => member.starred_at ?? member.created_at

function discoveryArticle(member: DiscoveryRow): DiscoveryArticlePreview {
  return {
    bookmark_uuid: member.uuid,
    ...headlineCopy(member),
    title: decodeEntities(headlineSource(member.alias_title, member.title)),
    site_name: member.site_name,
    url: member.target_url,
    added_at: new Date(addedAt(member)).toISOString(),
    cover: discoveryCover(member.cover),
    excerpt: discoveryExcerpt(member.excerpt),
    published_at: discoveryPublishedAt(member.excerpt, member.published_at).toISOString()
  }
}

function articlePreview(row: ArticleRecommendationRow): ArticleRecommendationPreview {
  return { id: row.id, sourceUserId: row.user_id, bookmarkUuid: row.uuid, title: row.title, url: row.target_url, collectionId: row.collection_id }
}

type RankedCollection = { item: CollectionRecommendation; sim1: number; vector: number[] }
type TraceCollection = {
  collection: string
  collection_score: number
  baseline_position: number | null
  ranked_position: number | null
  baseline: string[]
  comparison: ReturnType<typeof compareDiscoveryMembers> | null
}
export type RankTrace = { preference: 'saved_articles' | 'subscriptions'; scored_at: string; collections: TraceCollection[] }

export interface DiscoveryViewer {
  followedIds: number[]
  preference: { vector: number[] | null; failed: boolean }
}

/** Milliseconds per Discover stage and how the shared copy was found, reported as Server-Timing outside production. */
export interface DiscoveryTiming {
  steps: Record<string, number>
  cache?: 'hit' | 'stale' | 'miss'
}

export async function timed<T>(timing: DiscoveryTiming | undefined, step: string, run: () => Promise<T>): Promise<T> {
  const startedAt = performance.now()
  try {
    return await run()
  } finally {
    if (timing) timing.steps[step] = performance.now() - startedAt
  }
}

@injectable()
export class ContentRecommendationService {
  constructor(
    @inject(ContentRecommendationRepo) private repo: ContentRecommendationRepo,
    @inject(VectorMaintenanceService) private vectors: VectorMaintenanceService
  ) {}

  /**
   * Everything about Discover that does not depend on the viewer, from one read of every publisher Collection's stored
   * counts and newest members plus one read of the Collection vectors. Covers are returned as stored; the caller signs
   * them before the pool is shared.
   */
  async discoveryPool(publisherIds: number[], now = Date.now()): Promise<DiscoveryPool> {
    const pool: DiscoveryPool = { generated_at: new Date(now).toISOString(), collections: [], vectors: null }
    const rows = await this.repo.getDiscovery(publisherIds, DISCOVERY_SCAN)
    // Every row carries its Collection's statistics; members are ordered by added time, newest first
    const latest = new Map<number, DiscoveryRow[]>()
    for (const row of rows) latest.set(row.collection_id, [...(latest.get(row.collection_id) ?? []), row])
    const time = (value: Date | string) => new Date(value).getTime()
    const weekStart = discoveryWeekStart(now)
    const addedSince = daysBefore(now, DISCOVERY_RECENT_DAYS).getTime()
    const publishedSince = daysBefore(now, DISCOVERY_PUBLISHED_DAYS).getTime()
    const recent = (member: DiscoveryRow) => {
      const published = discoveryPublishedAt(member.excerpt, member.published_at).getTime()
      return time(addedAt(member)) >= addedSince && published >= publishedSince && published <= now
    }
    for (const unordered of latest.values()) {
      const members = unordered.sort((a, b) => time(addedAt(b)) - time(addedAt(a)))
      const newest = members.slice(0, DISCOVERY_LATEST)
      const stats = members[0]
      const entry = {
        id: stats.collection_id,
        member_count: stats.member_count ?? 0,
        subscriber_count: stats.subscriber_count ?? 0,
        // A count kept from an earlier week is stale; the next addition restarts it
        week_count: stats.last_weekly_at && time(stats.last_weekly_at) >= weekStart ? (stats.last_weekly_count ?? 0) : 0,
        last_added_at: new Date(addedAt(stats)).toISOString(),
        // The original WeChat minute, as shown on the page, so an old article captured today does not look fresh
        newest_published_at: new Date(Math.max(...newest.map(member => discoveryPublishedAt(member.excerpt, member.published_at).getTime()))).toISOString(),
        followed: false
      }
      if (!isDiscoveryEligible(entry, now)) continue
      // Each Collection offers its newest recent members, those with a cover first, so the front page has pictures
      const fresh = members.filter(recent)
      const covered = fresh.filter(member => discoveryCover(member.cover))
      const candidates = [...covered, ...fresh.filter(member => !covered.includes(member))].slice(0, DISCOVERY_STREAM_PER_COLLECTION)
      pool.collections.push({
        id: entry.id,
        code: stats.collection_code,
        ...collectionCopy(stats),
        name: stats.display_name,
        description: stats.description,
        avatar: stats.avatar && /^https?:\/\//i.test(stats.avatar) ? stats.avatar : '',
        member_count: entry.member_count,
        subscriber_count: entry.subscriber_count,
        week_count: entry.week_count,
        last_added_at: entry.last_added_at,
        newest_published_at: entry.newest_published_at,
        previews: newest.map(discoveryArticle),
        candidates: candidates.map(member => ({
          article: discoveryArticle(member),
          collection_id: member.collection_id,
          user_id: member.user_id,
          bookmark_id: member.id,
          published_at: discoveryPublishedAt(member.excerpt, member.published_at).toISOString()
        }))
      })
    }
    if (!pool.collections.length) return pool
    const vectors = await this.vectors.readCollections(pool.collections.map(collection => collection.id)).catch(error => {
      console.error('[discovery] collection vectors unavailable', error)
      return null
    })
    pool.vectors = vectors ? encodeDiscoveryVectors(vectors) : null
    return pool
  }

  /** What a signed-in viewer adds to the shared pool: their subscriptions and their preference vector. */
  async discoveryViewer(viewerId: number, timing?: DiscoveryTiming): Promise<DiscoveryViewer> {
    const [followedIds, preference] = await Promise.all([
      timed(timing, 'subscriptions', () => this.repo.getFollowedCollectionIds(viewerId)),
      timed(timing, 'preference', () => this.discoveryPreference(viewerId))
    ])
    return { followedIds, preference }
  }

  /**
   * The Discover page over the shared pool; a null viewer is anonymous. A personalized viewer adds one read of the
   * stream candidates' article vectors.
   */
  async discovery(pool: DiscoveryPool, viewer: DiscoveryViewer | null, now = Date.now(), timing?: DiscoveryTiming): Promise<CollectionDiscovery> {
    const preference = viewer?.preference ?? { vector: null, failed: false }
    const result: CollectionDiscovery = { signed_in: !!viewer, personalized: false, generated_at: pool.generated_at, collections: [], articles: [] }
    const followed = new Set(viewer?.followedIds ?? [])
    const entries = pool.collections.map(collection => ({ ...collection, followed: followed.has(collection.id) }))
    if (!entries.length) return result
    const collectionVectors = pool.vectors ? decodeDiscoveryVectors(pool.vectors) : null

    const base = discoveryBaseScores(entries, now)
    // Affinity is min-max normalized, so it carries a signal only across at least two Collection vectors
    const personalized = !!(preference.vector && collectionVectors && collectionVectors.size >= 2)
    const scores = personalized ? personalizedScores(base, preference.vector!, collectionVectors!) : base
    const ordered = orderDiscoveryCollections(entries, scores, collectionVectors)
    const recommended = new Set(
      personalized
        ? ordered
            .filter(entry => !entry.followed)
            .slice(0, DISCOVERY_RECOMMENDED)
            .map(entry => entry.id)
        : []
    )
    result.personalized = personalized
    if (viewer && !preference.vector && !preference.failed) result.reason = 'cold_start'
    result.collections = ordered.map(entry => ({
      code: entry.code,
      name: entry.name,
      ...(entry.translations && { translations: entry.translations }),
      description: entry.description,
      avatar: entry.avatar,
      article_count: entry.member_count,
      week_count: entry.week_count,
      subscriber_count: entry.subscriber_count,
      followed: entry.followed,
      recommended: recommended.has(entry.id),
      previews: entry.previews
    }))

    // A signed-in reader's subscribed Collections already reach the Inbox
    const candidates = entries.filter(entry => !entry.followed).flatMap(entry => entry.candidates)
    const articleVectors =
      personalized && candidates.length
        ? await timed(timing, 'article_vectors', () =>
            this.vectors.readArticles(candidates.map(candidate => ({ userId: candidate.user_id, id: candidate.bookmark_id }))).catch(error => {
              console.error('[discovery] article vectors unavailable', error)
              return null
            })
          )
        : null
    const codes = new Map(entries.map(entry => [entry.id, entry.code]))
    result.articles = rankDiscoveryArticles(
      candidates.map(member => ({
        member,
        url: member.article.url,
        collectionId: member.collection_id,
        publishedAt: member.published_at,
        vector: articleVectors?.get(articleVectorId({ userId: member.user_id, id: member.bookmark_id }))
      })),
      now,
      articleVectors ? preference.vector : null
    ).map(({ candidate: { member }, interest }) => ({
      ...member.article,
      collection_code: codes.get(member.collection_id) ?? '',
      ...(interest ? { reason: 'interest' as const } : {})
    }))
    return result
  }

  private async discoveryPreference(viewerId: number): Promise<{ vector: number[] | null; failed: boolean }> {
    let failed = false
    const read = (kind: PreferenceKind) =>
      this.vectors.readUser(viewerId, kind).then(
        vector => (vector?.some(value => value !== 0) ? vector : null),
        error => {
          console.error(`[discovery] ${kind} preference unavailable`, error)
          failed = true
          return null
        }
      )
    // Both are read at once and fail independently; the saved-article preference wins when it exists
    const [articles, subscriptions] = await Promise.all([read('article'), read('collection')])
    const vector = articles ?? subscriptions
    return { vector, failed: !vector && failed }
  }

  async articles(_userId: number, preferenceKind: PreferenceKind = 'article', _limit = 10): Promise<RecommendationResult<ArticleRecommendation>> {
    if (preferenceKind !== 'article') throw new Error('invalid_preference_kind')
    return { items: [], preferenceKind, reason: 'no_public_candidates' }
  }

  async collections(
    userId: number,
    preferenceKind: PreferenceKind = 'collection',
    limit = 10,
    observe?: (evaluate: () => Promise<RankTrace>) => void
  ): Promise<RecommendationResult<CollectionRecommendation>> {
    if (preferenceKind !== 'collection') throw new Error('invalid_preference_kind')
    const preference = await this.vectors.readUser(userId, preferenceKind)
    if (!preference?.some(value => value !== 0)) return { items: [], preferenceKind, reason: 'cold_start' }
    const candidates = await this.vectors.queryCollections(preference, { limit: NATIVE_TOP_K })
    const ids = [...new Set(candidates.map(candidate => candidate.id))]
    if (!ids.length) return { items: [], preferenceKind, reason: 'no_public_candidates' }
    const rows = await this.repo.getCollectionCandidates(ids, userId)
    const vectors = await this.vectors.readCollections(rows.map(row => row.id))
    const collections = rows
      .flatMap(row => {
        const vector = vectors.get(row.id)
        return vector ? [{ row, vector, score: cosineSimilarity(preference, vector) }] : []
      })
      .sort((a, b) => b.score - a.score || a.row.id - b.row.id)
      .slice(0, MMR_CANDIDATES)
    if (!collections.length) return { items: [], preferenceKind, reason: 'no_public_candidates' }
    const members = await this.repo.getRecentMembers(
      collections.map(collection => collection.row.id),
      PREVIEW_MEMBERS
    )
    const ranked: RankedCollection[] = []
    for (const { row, score, vector } of collections) {
      const recent = members.filter(member => member.collection_id === row.id)
      if (!recent.length) continue
      ranked.push({
        sim1: score,
        vector,
        item: {
          id: row.id,
          code: row.collection_code,
          name: row.display_name,
          description: row.description,
          score,
          articles: recent.map(articlePreview)
        }
      })
    }
    const items = mmrSelect(ranked, limit, MMR_LAMBDA)
    if (observe && items.length) observe(() => this.compareCollections(userId, preference, ranked, items, limit))
    return { items, preferenceKind, ...(!items.length ? { reason: 'no_public_candidates' as const } : {}) }
  }

  private async compareCollections(userId: number, preference: number[], ranked: RankedCollection[], baseline: CollectionRecommendation[], limit: number): Promise<RankTrace> {
    const pool = await this.repo.getRecentMembers(
      ranked.map(({ item }) => item.id),
      TRACE_MEMBER_WINDOW,
      userId
    )
    const eligible = new Set(pool.map(member => member.collection_id))
    const chosen = mmrSelect(
      ranked.filter(({ item }) => eligible.has(item.id)),
      limit,
      MMR_LAMBDA
    )
    const ids = new Set(chosen.map(item => item.id))
    const pairs = pool.filter(member => ids.has(member.collection_id)).map(member => ({ userId: member.user_id, id: member.id }))
    const [saved, vectors] = await Promise.all([this.vectors.readUser(userId, 'article'), this.vectors.readArticles(pairs)])
    const visible = await this.repo.getRecentMembers([...ids], TRACE_MEMBER_WINDOW, userId)
    const now = Date.now()
    const collections: TraceCollection[] = baseline.map((item, i) => ({
      collection: item.code,
      collection_score: item.score,
      baseline_position: i,
      ranked_position: null,
      baseline: item.articles.map(member => member.bookmarkUuid),
      comparison: null
    }))
    let position = 0
    for (const item of chosen) {
      const members = visible
        .filter(row => row.collection_id === item.id)
        .map(row => ({
          uuid: row.uuid,
          url: row.target_url,
          publishedAt: row.published_at,
          vector: vectors.get(articleVectorId({ userId: row.user_id, id: row.id }))
        }))
      if (!members.length) continue
      const existing = collections.find(row => row.collection === item.code)
      const trace = existing ?? { collection: item.code, collection_score: item.score, baseline_position: null, ranked_position: null, baseline: [], comparison: null }
      trace.ranked_position = position++
      trace.comparison = compareDiscoveryMembers(members, saved ?? preference, preference, now)
      if (!existing) collections.push(trace)
    }
    return { preference: saved ? 'saved_articles' : 'subscriptions', scored_at: new Date(now).toISOString(), collections }
  }
}
