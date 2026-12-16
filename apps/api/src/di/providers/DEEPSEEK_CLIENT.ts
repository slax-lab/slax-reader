import type { Container } from '@/decorators/di'
import type { ContextManager } from '@/utils/context'
import { DEEPSEEK_CLIENT } from '@/const/symbol'
import { DeepSeekClient } from '@/infra/external/deepseekClient'

export const provide = (ctx: ContextManager, target: Container): void => target.register(DEEPSEEK_CLIENT, { useFactory: () => new DeepSeekClient(ctx.env) })
