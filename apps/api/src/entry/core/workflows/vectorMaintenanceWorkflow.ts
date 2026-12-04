import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'
import { container } from '@/decorators/di'
import { initializeCore, initializeInfrastructure } from '@/di/generated/core/dependency'
import { ContextManager } from '@/utils/context'
import { VectorMaintenanceService } from '@/domain/vectorMaintenance'
import type { VectorMaintenanceEvent, VectorMaintenanceWorkflowParams } from '@/domain/vectorMaintenanceHooks'
import { articleVectorId, type VectorRefreshResult, type VectorTarget } from '@/utils/vectorMaintenanceTypes'

const retry = { retries: { limit: 5, delay: '10 seconds' as const, backoff: 'exponential' as const }, timeout: '10 minutes' as const }
const ARTICLE_INDEX_WAIT = '10 minutes' as const

export const validateMaintenanceEvent = (target: VectorMaintenanceEvent): void => {
  const validId = (id: number) => Number.isSafeInteger(id) && id > 0
  if (!target || typeof target !== 'object') throw new Error('invalid_vector_maintenance_event')
  if (target.mode !== undefined && (target.kind !== 'article' || target.mode !== 'relation')) throw new Error('invalid_vector_maintenance_event')
  switch (target.kind) {
    case 'article':
      if (validId(target.id) && validId(target.userId)) return
      break
    case 'collection':
      if (validId(target.id)) return
      break
    case 'user':
      if (validId(target.id) && ['article', 'collection'].includes(target.preference)) return
  }
  throw new Error('invalid_vector_maintenance_event')
}

export const requireRefreshSuccess = (result: VectorRefreshResult): VectorRefreshResult => {
  if (result.state === 'failed') throw new Error(result.reason || 'vector_refresh_failed')
  if (result.state === 'written' && !result.vectorIds.length) throw new Error('vector_refresh_missing_ids')
  return result
}

export const verifyVectorVisibility = async (service: VectorMaintenanceService, result: VectorRefreshResult): Promise<void> => {
  requireRefreshSuccess(result)
  if (!(await service.verifyRefresh(result))) throw new Error('vector_mutation_not_visible')
}

export class VectorMaintenanceWorkflow extends WorkflowEntrypoint<Env, VectorMaintenanceWorkflowParams> {
  private async refresh(service: VectorMaintenanceService, target: Exclude<VectorTarget, { kind: 'article' }>, step: WorkflowStep, name: string) {
    const result = await step.do(`${name}-write`, retry, async () =>
      requireRefreshSuccess(await (target.kind === 'collection' ? service.applyCollection(target.id) : service.refreshUser(target.id, target.preference)))
    )
    await step.do(`${name}-visible`, retry, () => verifyVectorVisibility(service, result))
    return result
  }

  async run(event: WorkflowEvent<VectorMaintenanceWorkflowParams>, step: WorkflowStep) {
    const { target, eventId } = event.payload
    validateMaintenanceEvent(target)
    if (eventId !== undefined && (typeof eventId !== 'string' || !eventId)) throw new Error('invalid_vector_maintenance_event')

    initializeCore()
    const currentContainer = container.clone()
    const ctxManager = new ContextManager(this.ctx, this.env)
    try {
      initializeInfrastructure(ctxManager, currentContainer)
      const service = currentContainer.resolve(VectorMaintenanceService)

      if (target.kind === 'article') {
        const identity = { userId: target.userId, id: target.id }
        const written = await step.do('article-write', retry, async () => {
          const accepted = event.payload.acceptedArticle
          if (accepted) {
            if (accepted.target.kind !== 'article' || accepted.target.id !== identity.id || accepted.target.userId !== identity.userId)
              throw new Error('invalid_vector_maintenance_event')
            return { result: requireRefreshSuccess(accepted), previous: event.payload.acceptedPrevious ?? null }
          }
          if (target.mode === 'relation') {
            const { result, previous } = await service.refreshArticleRelationWithPrevious(identity)
            return { result: requireRefreshSuccess(result), previous }
          }
          const { results, previous } = await service.refreshArticlesWithPrevious([identity])
          if (results.length !== 1) throw new Error('vector_refresh_missing_result')
          return { result: requireRefreshSuccess(results[0]), previous: previous[articleVectorId(identity)] ?? null }
        })
        // Vectorize applies writes in batches minutes apart; owner publication reads the article vector back.
        // A write that mutated nothing (relation-only event, reused vector) has no batch to wait for.
        if (written.result.mutationIds.length) await step.sleep('wait-article-indexed', ARTICLE_INDEX_WAIT)
        // The article check is read-only and owner apply is idempotent by token, so one retryable step holds both.
        const applied = await step.do('preference-write', retry, async () => {
          await verifyVectorVisibility(service, written.result)
          return service.applyArticle(identity, written.previous ?? undefined)
        })
        // Nothing later reads the published projections, so they are not re-verified here.
        for (const output of applied) {
          if (output.state !== 'failed') continue
          await step.do(`preference-${output.target.kind}-${output.target.id}-retry-write`, retry, async () =>
            requireRefreshSuccess(output.target.kind === 'collection' ? await service.applyCollection(output.target.id) : await service.refreshUser(output.target.id, 'article'))
          )
        }
        return
      }

      if (target.kind === 'collection') {
        await this.refresh(service, target, step, `collection-${target.id}`)
        return
      }

      if (target.kind === 'user') {
        await this.refresh(service, target, step, target.preference === 'collection' ? 'retire-collection-preference' : 'article-preference')
      }
    } finally {
      await ctxManager.cleanup()
    }
  }
}
