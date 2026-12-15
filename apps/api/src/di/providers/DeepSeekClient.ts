import type { Container } from '@/decorators/di'
import type { ContextManager } from '@/utils/context'
import { DeepSeekClient } from '@/infra/external/deepseekClient'

export const provide = (ctx: ContextManager, target: Container): void => target.register(DeepSeekClient, { useFactory: () => new DeepSeekClient(ctx.env) })
