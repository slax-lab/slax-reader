import type { AddBookmarkResponse } from '@slax-reader/contracts'
import { assertExternalNewsletterTarget } from '@/utils/newsletterTarget'
import { inject, injectable } from '../../decorators/di'
import { ContextManager } from '@/utils/context'
import { BookmarkService } from '../bookmark'
import { CrawlService } from '../crawl'
import { callbackType } from '../../infra/queue/queueClient'
import type { addBookmarkReq, addUrlBookmarkReq } from '@/domain/bookmark'
import { needsResolve } from '../../utils/platformDetector'
import { LabService } from '../lab'
import { MultiLangError } from '@/utils/multiLangError'
import { ErrorName } from '@/const/err'

const alertTargetUrl = (value?: string) => {
  if (!value) return ''
  try {
    const url = new URL(value)
    return `${url.origin}${url.pathname}`
  } catch {
    return 'invalid'
  }
}

const isUserInputError = (error: unknown) => error instanceof MultiLangError && error.name === ErrorName.ERROR_PARAM

export interface PreWorkflowResult extends Pick<AddBookmarkResponse, 'fork_receipt'> {
  bookmarkId: number
  isShortcut: boolean
  workflowParams: {
    url: string
    bookmarkId: number
    userId: number
    captureRevision?: string
    inlineContent?: string
    publishedAt?: string
  } | null
}

@injectable()
export class BookmarkAddOrchestrator {
  constructor(
    @inject(BookmarkService) private bookmarkService: BookmarkService,
    @inject(CrawlService) private crawlService: CrawlService
  ) {}

  public async addByUrl(ctx: ContextManager, req: addUrlBookmarkReq, opts: { callback?: callbackType; callbackPayload?: any } = {}): Promise<PreWorkflowResult> {
    assertExternalNewsletterTarget(req?.target_url)
    try {
      // 解短链降级：失败时仍用原 URL，但同步告警
      await this.tryResolveShortLink(ctx, req)

      const res = await this.bookmarkService.addUrlBookmark(ctx, req, opts.callback ?? callbackType.NOT_CALLBACK, opts.callbackPayload ?? {})

      // shortcut 类型直接返回 bookmarkId
      if (typeof res === 'number') {
        return { bookmarkId: res, isShortcut: true, workflowParams: null }
      }
      if ('kind' in res) {
        return { bookmarkId: res.bookmark_id, isShortcut: false, workflowParams: null, fork_receipt: res.fork_receipt }
      }

      // 普通类型：需要触发 workflow
      return {
        bookmarkId: res.info.bookmarkId,
        isShortcut: false,
        workflowParams: {
          url: res.info.targetUrl,
          bookmarkId: res.info.bookmarkId,
          captureRevision: res.info.captureRevision,
          userId: res.info.userId,
          publishedAt: res.info.publishedAt
        }
      }
    } catch (e) {
      // Labs 拦截是预期行为，告警只留给故障
      if (LabService.isLabDisabledError(e)) throw e
      // Invalid user input is a client error, not a system fault worth alerting on.
      if (isUserInputError(e)) throw e
      const errMsg = e instanceof Error ? e.message : String(e)
      ctx.execution.waitUntil(
        this.crawlService.pushBookmarkFailureAlert(ctx.getUserId(), 'pre_workflow.invalid_input', {
          source: 'add_url',
          url: alertTargetUrl(req.target_url),
          user_id: ctx.getUserId(),
          error: errMsg
        })
      )
      throw e
    }
  }

  public async addByContent(ctx: ContextManager, req: addBookmarkReq): Promise<PreWorkflowResult & { resource?: string }> {
    assertExternalNewsletterTarget(req?.target_url)
    try {
      const res = await this.bookmarkService.addBookmark(ctx, req)

      if (typeof res === 'number') {
        return { bookmarkId: res, isShortcut: true, workflowParams: null }
      }
      if ('kind' in res) {
        return { bookmarkId: res.bookmark_id, isShortcut: false, workflowParams: null }
      }

      return {
        bookmarkId: res.info.bookmarkId,
        isShortcut: false,
        workflowParams: {
          url: res.info.targetUrl,
          bookmarkId: res.info.bookmarkId,
          captureRevision: res.info.captureRevision,
          userId: res.info.userId,
          inlineContent: res.info.resource && res.info.resource.length > 0 ? res.info.resource : undefined,
          publishedAt: res.info.publishedAt
        },
        resource: res.info.resource
      }
    } catch (e) {
      if (LabService.isLabDisabledError(e)) throw e
      if (isUserInputError(e)) throw e
      const errMsg = e instanceof Error ? e.message : String(e)
      ctx.execution.waitUntil(
        this.crawlService.pushBookmarkFailureAlert(ctx.getUserId(), 'pre_workflow.invalid_input', {
          source: 'add',
          url: alertTargetUrl(req.target_url),
          user_id: ctx.getUserId(),
          error: errMsg
        })
      )
      throw e
    }
  }

  public async kickoffWorkflow(
    ctx: ContextManager,
    params: {
      url: string
      bookmarkId: number
      userId: number
      captureRevision?: string
      inlineContent?: string
      publishedAt?: string
    },
    opts: {
      callbackChatId?: number
      callbackOriginMessageId?: number
      ignoreGenerateTag?: boolean
    } = {}
  ) {
    try {
      await this.crawlService.createWorkflow(
        ctx.env,
        {
          url: params.url,
          bookmarkId: params.bookmarkId,
          userId: params.userId,
          enUserId: ctx.getEncodeUserId(),
          userLang: ctx.getlang(),
          callbackChatId: opts.callbackChatId ?? 0,
          callbackOriginMessageId: opts.callbackOriginMessageId ?? 0,
          ignoreGenerateTag: opts.ignoreGenerateTag ?? false,
          captureRevision: params.captureRevision,
          inlineContent: params.inlineContent,
          publishedAt: params.publishedAt
        },
        3,
        ctx
      )
    } catch (e) {
      console.error(`kickoffWorkflow failed for bookmark ${params.bookmarkId}: ${e}`)
    }
  }

  private async tryResolveShortLink(ctx: ContextManager, req: addUrlBookmarkReq) {
    if (!needsResolve(req.target_url)) return
    try {
      const url = await this.crawlService.resolveFinalUrl(ctx, req.target_url)
      if (url) req.target_url = url
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e)
      console.error(`resolveFinalUrl failed for ${req.target_url}, falling back to original: ${errMsg}`)
      ctx.execution.waitUntil(
        this.crawlService.pushBookmarkFailureAlert(ctx.getUserId(), 'pre_workflow.resolve_short_link_failed', {
          url: alertTargetUrl(req.target_url),
          user_id: ctx.getUserId(),
          error: errMsg
        })
      )
    }
  }
}
