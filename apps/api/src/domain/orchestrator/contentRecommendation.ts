import { isWhiteEmail } from '@/utils/internalEmail'
import { inject, injectable } from '@/decorators/di'
import { ContextManager } from '@/utils/context'
import { recommendationAlgorithm, type RecommendationFeedback } from '@/utils/recommendationFeedback'
import type { PreferenceKind } from '@/utils/vectorMaintenanceTypes'
import { ContentRecommendationService, type RankTrace } from '../contentRecommendation'
import { submitServerEvent, submitServerEvents } from '../events'
import { publisherUserIds } from '@/utils/publishedTime'
import { buildImageProxyUrl } from '@/utils/imager'
import type { CollectionDiscovery, DiscoveryArticlePreview } from '@slax-reader/contracts/collections'

@injectable()
export class ContentRecommendationOrchestrator {
  constructor(@inject(ContentRecommendationService) private recommendations: ContentRecommendationService) {}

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

  public async discovery(ctx: ContextManager): Promise<CollectionDiscovery> {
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
