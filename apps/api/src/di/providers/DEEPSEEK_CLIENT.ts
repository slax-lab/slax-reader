import type { Container } from '@/decorators/di'
import type { ContextManager } from '@/utils/context'
import { DEEPSEEK_CLIENT } from '@/const/symbol'
import { DeepSeekClient } from '@/infra/external/deepseekClient'

export const provide = (ctx: ContextManager, target: Container): void =>
  target.register(DEEPSEEK_CLIENT, {
    useFactory: () =>
      new DeepSeekClient({
        DEEPSEEK_API_KEY: ctx.env.DEEPSEEK_TRANSLATE_API_KEY?.trim() || (ctx.env.RUN_ENV === 'development' ? ctx.env.DEEPSEEK_API_KEY : undefined)
      })
  })
