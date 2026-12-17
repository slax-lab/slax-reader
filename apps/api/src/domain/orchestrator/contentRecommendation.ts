import { isWhiteEmail } from '@/utils/internalEmail'
import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import { ContextManager } from '@/utils/context'
import { recommendationAlgorithm, type RecommendationFeedback } from '@/utils/recommendationFeedback'
import type { PreferenceKind } from '@/utils/vectorMaintenanceTypes'
import { ContentRecommendationService, timed, type DiscoveryTiming, type RankTrace } from '../contentRecommendation'
import { submitServerEvent, submitServerEvents } from '../events'
import { publisherUserIds } from '@/utils/publishedTime'
import { buildImageProxyUrl } from '@/utils/imager'
import { DiscoveryCacheRepo } from '@/infra/repository/redisDiscoveryCache'
import type { DiscoveryPool } from '@/utils/discoveryRanking'
import type { CollectionDiscovery, DiscoveryArticlePreview } from '@slax-reader/contracts/collections'

// Discover keeps two shared copies in Redis: the anonymous page and the viewer-independent pool that signed-in pages are
// computed from. After 10 minutes one request rebuilds both in the background while everyone keeps the stale copies, so
// publisher additions appear within about 10 minutes and the database sees one build per interval. The copies are kept a
// day, so only an idle day or a cold cache builds in the request.
const DISCOVERY_FRESH_MS = 10 * 60_000
const DISCOVERY_KEEP_SECONDS = 24 * 60 * 60
const DISCOVERY_REFRESH_LOCK_SECONDS = 60

type DiscoveryCopies = { page: CollectionDiscovery; pool: DiscoveryPool }

@injectable()
export class ContentRecommendationOrchestrator {
  constructor(
    @inject(ContentRecommendationService) private recommendations: ContentRecommendationService,
    @inject(DiscoveryCacheRepo) private discoveryCache: LazyInstance<DiscoveryCacheRepo>
  ) {}

  public async recommend(ctx: ContextManager, request: Request, kind: PreferenceKind, params: { limit: number; preferenceKind: PreferenceKind }) {
    const userId = ctx.getUserId()
    const impressionId = crypto.randomUUID()
    const algorithm = await recommendationAlgorithm()
    let evaluate: (() => Promise<RankTrace>) | undefined
    const traceRequested = kind === 'collection' && request.headers.get('Prefer') === 'slax-rank-trace' && isWhiteEmail(ctx.env, ctx.getUserEmail())
    const result =
      kind === 'article'
        ? await this.recommendations.articles(userId, params.preferenceKind, params.limit)
        : traceRequested
          ? await this.recommendations.collections(userId, params.preferenceKind, params.limit, compare => {
              evaluate = compare
            })
          : await this.recommendations.collections(userId, params.preferenceKind, params.limit)
    if (traceRequested) {
      let expectedCollections = 0
      let status: 'complete' | 'empty' | 'failed' = 'empty'
      try {
        if (evaluate) {
          const trace = await evaluate()
          expectedCollections = trace.collections.length
          submitServerEvents(
            ctx,
            request,
            trace.collections.map(collection => ({
              eventName: 'recommendation_collection_comparison',
              properties: { impression_id: impressionId, trace_version: 1, preference: trace.preference, scored_at: trace.scored_at, ...collection }
            }))
          )
          status = 'complete'
        }
      } catch {
        status = 'failed'
      }
      submitServerEvent(ctx, request, 'recommendation_comparison_finished', {
        impression_id: impressionId,
        trace_version: 1,
        status,
        expected_collections: expectedCollections
      })
    }
    submitServerEvent(ctx, request, 'recommendation_served', {
      impression_id: impressionId,
      kind,
      algorithm,
      ...(result.reason ? { reason: result.reason } : {}),
      items: result.items.map((item, position) => ({ position, item_id: 'bookmarkUuid' in item ? item.bookmarkUuid : item.code, score: item.score }))
    })
    return { ...result, impressionId, algorithm }
  }

  /**
   * Anonymous visitors get the shared page. Signed-in readers get a page computed from the shared pool with their
   * subscriptions and preference read for the request.
   */
  public async discovery(ctx: ContextManager, timing?: DiscoveryTiming): Promise<CollectionDiscovery> {
    const environment = discoveryEnvironment(ctx.env)
    const viewerId = ctx.getUserId()
    if (viewerId <= 0) {
      return timed(timing, 'page', () =>
        this.sharedCopy(
          ctx,
          environment,
          cache => cache.getAnonymous(environment),
          copies => copies.page,
          timing
        )
      )
    }
    const [pool, viewer] = await Promise.all([
      timed(timing, 'pool', () =>
        this.sharedCopy(
          ctx,
          environment,
          cache => cache.getPool(environment),
          copies => copies.pool,
          timing
        )
      ),
      this.recommendations.discoveryViewer(viewerId, timing)
    ])
    return this.recommendations.discovery(pool, viewer, Date.now(), timing)
  }

  private async sharedCopy<T extends { generated_at: string }>(
    ctx: ContextManager,
    environment: string,
    read: (cache: DiscoveryCacheRepo) => Promise<T | null>,
    pick: (copies: DiscoveryCopies) => T,
    timing?: DiscoveryTiming
  ): Promise<T> {
    const cached = await read(this.discoveryCache()).catch(error => {
      console.error('[discovery] shared cache unavailable', error)
      return null
    })
    if (!cached) {
      if (timing) timing.cache = 'miss'
      return pick(await this.rebuild(ctx, environment))
    }
    const stale = !(Date.now() - Date.parse(cached.generated_at) < DISCOVERY_FRESH_MS)
    if (timing) timing.cache = stale ? 'stale' : 'hit'
    if (stale) ctx.execution.waitUntil(this.refresh(ctx, environment))
    return cached
  }

  private async rebuild(ctx: ContextManager, environment: string): Promise<DiscoveryCopies> {
    const pool = await this.buildPool(ctx)
    const copies = { pool, page: await this.recommendations.discovery(pool, null) }
    await this.discoveryCache()
      .save(environment, copies, DISCOVERY_KEEP_SECONDS)
      .catch(error => console.error('[discovery] shared cache write failed', error))
    return copies
  }

  private async refresh(ctx: ContextManager, environment: string): Promise<void> {
    try {
      if (await this.discoveryCache().claimRefresh(environment, DISCOVERY_REFRESH_LOCK_SECONDS)) await this.rebuild(ctx, environment)
    } catch (error) {
      console.error('[discovery] shared cache refresh failed', error)
    }
  }

  private async buildPool(ctx: ContextManager): Promise<DiscoveryPool> {
    const pool = await this.recommendations.discoveryPool(publisherUserIds(ctx.env))
    // Covers load through the signed image proxy so hotlink-protected sources such as WeChat still render
    const proxied = async (article: DiscoveryArticlePreview): Promise<DiscoveryArticlePreview> => {
      if (!article.cover) return article
      try {
        return { ...article, cover: await buildImageProxyUrl(ctx.env, article.cover, article.url) }
      } catch {
        return { ...article, cover: '' }
      }
    }
    return {
      ...pool,
      collections: await Promise.all(
        pool.collections.map(async collection => ({
          ...collection,
          previews: await Promise.all(collection.previews.map(proxied)),
          candidates: await Promise.all(collection.candidates.map(async candidate => ({ ...candidate, article: await proxied(candidate.article) })))
        }))
      )
    }
  }

  public feedback(ctx: ContextManager, request: Request, feedback: RecommendationFeedback) {
    submitServerEvents(
      ctx,
      request,
      feedback.events.map(event => ({
        eventName: 'recommendation_feedback',
        properties: { impression_id: feedback.impression_id, kind: feedback.kind, item_id: event.item_id, position: event.position, action: event.action },
        options: { occurredAt: event.occurred_at }
      }))
    )
    return { received: feedback.events.length }
  }
}

/** One deployment: remote environments all run with RUN_ENV=prod and differ in RUN_TYPE. */
function discoveryEnvironment(env: Env): string {
  return `${env.RUN_TYPE}:${env.RUN_ENV}`
}
