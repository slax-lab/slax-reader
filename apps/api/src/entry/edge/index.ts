import { ARTICLE_RUM_PATH } from '@slax-reader/contracts/article-rum'

import { ContextManager } from '@/utils/context'
import { authToken, isWhitelisted } from '@/middleware/auth'
import { rateLimit } from '@/middleware/rateLimit'
import { cors, applyApiResponseHeaders } from '@/middleware/cors'
import { Failed } from '@/utils/responseUtils'
import { ServerError, UnauthorizedError } from '@/const/err'
import { MultiLangError } from '@/utils/multiLangError'
import { EDGE_SECRET_HEADER, EDGE_IDENTITY_HEADER, EDGE_RAY_ID_HEADER, encodeEdgeIdentity } from '@/const/edge'
import { matchCacheableRequest } from '@/middleware/cacheableRoutes'
import { applyCacheHeaders } from '@/middleware/cacheHeaders'
import { ContentEntry } from './contentEntry'
import { handleArticleRum } from '@/handler/http/articleRum'
import { handleImageProxy } from '@/handler/http/imageProxy'
import { isAiRoute } from '@/const/routes'
import { forwardEmail, forwardQueue, forwardScheduled } from './jobs'

type ForwardMode = 'user' | 'anon' | 'apikey'

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    request = new Request(request.url, request)
    request.headers.delete(EDGE_SECRET_HEADER)
    request.headers.delete(EDGE_IDENTITY_HEADER)
    request.headers.delete(EDGE_RAY_ID_HEADER)
    const pathname = new URL(request.url).pathname
    if (pathname === ARTICLE_RUM_PATH) return handleArticleRum(request, env.FRONT_END_URL)

    const ctxManager = new ContextManager(ctx, env)
    ctxManager.set('rayId', request.headers.get('CF-Ray') ?? '')

    const preflight = await cors(request, ctxManager)
    if (preflight) return preflight

    const authorization = request.headers.get('Authorization') ?? ''
    const apiKey = request.headers.get('X-API-Key') ?? ''

    try {
      if (matchCacheableRequest(new URL(request.url), request.method)) {
        const response = await handleImageProxy(ctxManager, request)
        return applyCacheHeaders(response, request)
      }

      if (apiKey !== '') return await forward(env, request, 'apikey', ctxManager)

      if (isWhitelisted(pathname) && authorization === '') return await forward(env, request, 'anon', ctxManager)

      if (authorization === '') return Failed(UnauthorizedError())

      await authToken(ctxManager, authorization.replace('Bearer ', ''))

      await rateLimit(request, ctxManager)

      return await forward(env, request, 'user', ctxManager)
    } catch (err) {
      if (err instanceof MultiLangError) return Failed(err)
      console.error(`[edge] ${request.method} ${pathname} error: ${err}`)
      return Failed(ServerError())
    }
  }
}

export default {
  ...worker,
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return applyApiResponseHeaders(await worker.fetch(request, env, ctx), request, env.FRONT_END_URL)
  },
  queue: forwardQueue,
  scheduled: forwardScheduled,
  email: forwardEmail
}

async function forward(env: Env, request: Request, mode: ForwardMode, ctx: ContextManager): Promise<Response> {
  const forwarded = new Request(request)

  forwarded.headers.delete(EDGE_SECRET_HEADER)
  forwarded.headers.delete(EDGE_IDENTITY_HEADER)
  forwarded.headers.delete(EDGE_RAY_ID_HEADER)
  const rayId = ctx.get('rayId')
  if (rayId) forwarded.headers.set(EDGE_RAY_ID_HEADER, rayId)

  const secret = env.EDGE_SHARED_SECRET
  if (mode === 'user' && !secret) throw new Error('EDGE_SHARED_SECRET is not configured')
  if (secret) forwarded.headers.set(EDGE_SECRET_HEADER, secret)

  if (mode === 'user') {
    forwarded.headers.delete('Authorization')
    if (secret) {
      forwarded.headers.set(
        EDGE_IDENTITY_HEADER,
        encodeEdgeIdentity({
          deId: ctx.getUserId(),
          enId: ctx.getEncodeUserId(),
          email: ctx.getUserEmail(),
          lang: ctx.getlang(),
          audience: 'reader'
        })
      )
    }
  }

  const target = isAiRoute(new URL(request.url).pathname) ? env.AIGC : env.CORE
  return target.fetch(forwarded)
}

export { ContentEntry }
export { SlaxJieba, SlaxWebSocketServer, ScreenshotBrowser } from '../retired'
