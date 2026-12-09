import { isWhiteEmail } from '@/utils/internalEmail'
import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import { ContextManager } from '@/utils/context'
import { recommendationAlgorithm, type RecommendationFeedback } from '@/utils/recommendationFeedback'
import type { PreferenceKind } from '@/utils/vectorMaintenanceTypes'
import { ContentRecommendationService, type RankTrace } from '../contentRecommendation'
import { submitServerEvent, submitServerEvents } from '../events'
import { publisherUserIds } from '@/utils/publishedTime'
import { buildImageProxyUrl } from '@/utils/imager'
import { DiscoveryCacheRepo } from '@/infra/repository/redisDiscoveryCache'
import type { CollectionDiscovery, DiscoveryArticlePreview } from '@slax-reader/contracts/collections'

// Anonymous visitors share one page from Redis. After 10 minutes one request rebuilds it in the background while
// everyone keeps the stale copy, so publisher additions appear within about 10 minutes and the database sees one
// anonymous build per interval. The copy is kept a day, so only an idle day or a cold cache builds in the request.
const ANONYMOUS_FRESH_MS = 10 * 60_000
const ANONYMOUS_KEEP_SECONDS = 24 * 60 * 60
const ANONYMOUS_REFRESH_LOCK_SECONDS = 60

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

  /** Signed-in readers get their subscriptions and ranking live; anonymous visitors get the shared page. */
  public async discovery(ctx: ContextManager): Promise<CollectionDiscovery> {
    if (ctx.getUserId() > 0) return this.buildDiscovery(ctx)
    const cached = await this.discoveryCache()
      .getAnonymous(ctx.env.RUN_ENV)
      .catch(error => {
        console.error('[discovery] anonymous cache unavailable', error)
        return null
      })
    if (!cached) return this.rebuildAnonymous(ctx)
    if (!(Date.now() - Date.parse(cached.generated_at) < ANONYMOUS_FRESH_MS)) ctx.execution.waitUntil(this.refreshAnonymous(ctx))
    return cached
  }

  private async rebuildAnonymous(ctx: ContextManager): Promise<CollectionDiscovery> {
    const page = await this.buildDiscovery(ctx)
    await this.discoveryCache()
      .saveAnonymous(ctx.env.RUN_ENV, page, ANONYMOUS_KEEP_SECONDS)
      .catch(error => console.error('[discovery] anonymous cache write failed', error))
    return page
  }

  private async refreshAnonymous(ctx: ContextManager): Promise<void> {
    try {
      if (await this.discoveryCache().claimAnonymousRefresh(ctx.env.RUN_ENV, ANONYMOUS_REFRESH_LOCK_SECONDS)) await this.rebuildAnonymous(ctx)
    } catch (error) {
      console.error('[discovery] anonymous refresh failed', error)
    }
  }

  private async buildDiscovery(ctx: ContextManager): Promise<CollectionDiscovery> {
    const result = await this.recommendations.discovery(ctx.getUserId(), publisherUserIds(ctx.env))
    // Covers load through the signed image proxy so hotlink-protected sources such as WeChat still render
    const proxied = async <T extends DiscoveryArticlePreview>(article: T): Promise<T> => {
      if (!article.cover) return article
      try {
        return { ...article, cover: await buildImageProxyUrl(ctx.env, article.cover, article.url) }
      } catch {
        return { ...article, cover: '' }
      }
    }
    return {
      ...result,
      collections: await Promise.all(result.collections.map(async collection => ({ ...collection, previews: await Promise.all(collection.previews.map(proxied)) }))),
      articles: await Promise.all(result.articles.map(proxied))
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
