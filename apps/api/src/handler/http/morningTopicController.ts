import { ErrorParam } from '../../const/err'
import { Controller } from '../../decorators/controller'
import { inject } from '../../decorators/di'
import { Post } from '../../decorators/route'
import { MorningTopicService } from '../../domain/morningTopic'
import { ContextManager } from '../../utils/context'
import { isWhiteEmail } from '../../utils/internalEmail'
import { parseMatchRequest } from '../../utils/morningTopic'
import { publisherUserIds } from '../../utils/publishedTime'
import { RequestUtils } from '../../utils/requestUtils'
import { Failed, Successed } from '../../utils/responseUtils'
import { requireVectorRefreshSecret } from '../../utils/vectorRefreshAuth'

const MAX_BODY_BYTES = 1024 * 1024

function uncached(data: unknown): Response {
  const response = Successed(data)
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

// Operator requests of the morning topic trial, served by the AI Worker (see AI_ROUTES). They write nothing.
@Controller('/v1/recommendations/morning-topics')
export class MorningTopicController {
  constructor(@inject(MorningTopicService) private topics: MorningTopicService) {}

  @Post('/build')
  public async build(ctx: ContextManager, request: Request) {
    requireVectorRefreshSecret(request, ctx.env)
    const body = await RequestUtils.json<unknown>(request, MAX_BODY_BYTES).catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length) return Failed(ErrorParam())
    return uncached(await this.topics.build(publisherUserIds(ctx.env)))
  }

  @Post('/match')
  public async match(ctx: ContextManager, request: Request) {
    requireVectorRefreshSecret(request, ctx.env)
    const params = parseMatchRequest(await RequestUtils.json<unknown>(request, MAX_BODY_BYTES).catch(() => null))
    if (!params) return Failed(ErrorParam())
    const reader = await this.topics.getReader(params.user_id)
    if (!reader || !isWhiteEmail(ctx.env, reader.email)) return Failed(ErrorParam())
    return uncached(await this.topics.match(params.user_id, reader.lang, params.topics, params.delivered))
  }
}
