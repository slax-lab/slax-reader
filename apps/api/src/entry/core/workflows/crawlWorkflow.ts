import { container } from '@/decorators/di'
import { WorkflowEntrypoint, WorkflowEvent, WorkflowStep } from 'cloudflare:workers'
import { parseHTML } from 'linkedom'
import { NonRetryableError } from 'cloudflare:workflows'
import { initializeInfrastructure, initializeCore } from '@/di/generated/core/dependency'
import { ContextManager } from '@/utils/context'
import { WebxtractParseError } from '@/utils/parserUtils/webxtract'
import { CrawlService, JavaScriptNoticeError, MissingArticleOriginError, CrawlResult, TwitterFetched, ZhihuFetched } from '@/domain/crawl'
import type { XHSData, WeiboData } from '@/const/moreapi/base'
import type { RedditData } from '@/const/moreapi/reddit'
import { isWeixinImageShower, isWeixinLegacyImageShower } from '@/const/moreapi/weixin'
import { UrlParserHandler } from '@/domain/orchestrator/urlParser'
import { BookmarkForkService, type ForkWorkflowJob } from '@/domain/bookmarkFork'
import { BookmarkService } from '@/domain/bookmark'
import { LabService } from '@/domain/lab'
import { Hashid } from '@/utils/hashids'
import { queueStatus } from '@/infra/repository/dbBookmark'
import { callbackType } from '@/infra/queue/queueClient'
import { parserType } from '@/utils/urlPolicie'
import { TelegramBotService } from '@/domain/telegram'
import { MultiLangError } from '@/utils/multiLangError'
import { ErrorName } from '@/const/err'
import { ContentValidationWorkflowParams } from './contentValidationWorkflow'
import { ImportService } from '@/domain/import'
import { detectRoute, isSocialMediaRoute, normalizeYoutubeUrl, shouldUseZyteBrowserHtml } from '@/utils/platformDetector'
import { isProhibitedContentUrl } from '@/utils/prohibitedContentDetector'
import { OpenAIModerationClient, ModerationResult } from '@/infra/external/openaiModeration'
import { extractImageUrls } from '@/utils/htmlImages'
import { SlaxAlertBotClient } from '@/infra/external/slaxAlertBot'
import { EVENT_CONTEXT_KEY, type EventRequestContext } from '@/domain/events'
import { YoutubeArticleService } from '@/domain/youtubeArticle'
import { PodcastService, PODCAST_LAB } from '@/domain/podcast'
import { classifyPodcastUrl } from '@/utils/podcastSource'
import { isPublisherUser, publisherPublishedTime } from '@/utils/publishedTime'
import { ZhihuCaptureUnavailableError } from '@/infra/external/zhihu'

export interface CrawlWorkflowParams {
  fork?: ForkWorkflowJob
  captureRevision?: string
  eventContext?: EventRequestContext
  url: string
  bookmarkId: number
  userId: number
  enUserId: number
  userLang: string
  callbackChatId?: number
  callbackOriginMessageId?: number
  ignoreGenerateTag?: boolean
  inlineContent?: string
  useWebxtract?: boolean
  // ISO original publication time from an allowlisted publisher; applied once the capture is published.
  publishedAt?: string
  skipParse?: boolean
  repairPdfMetadata?: boolean
  importTaskId?: number
}

type JavaScriptBrowserRetry = { kind: 'retry_js_notice'; resolvedUrl: string; textLength: number }

type FetchedPayload =
  | {
      kind: 'twitter' | 'twitter_article'
      resolvedUrl: string
      data: TwitterFetched
      isSocialMedia: true
    }
  | { kind: 'xhs'; resolvedUrl: string; data: XHSData; isSocialMedia: true }
  | { kind: 'weibo'; resolvedUrl: string; data: WeiboData; isSocialMedia: true }
  | {
      kind: 'reddit'
      resolvedUrl: string
      data: RedditData
      isSocialMedia: true
    }
  | {
      kind: 'zhihu'
      resolvedUrl: string
      data: ZhihuFetched
      isSocialMedia: true
    }
  | { kind: 'pdf'; resolvedUrl: string; isSocialMedia: false; publishedRevision?: string }
  | {
      kind: 'parsed'
      resolvedUrl: string
      data: CrawlResult
      isSocialMedia: boolean
      podcast?: boolean
    }
  | {
      kind: 'shortCircuit'
      resolvedUrl: string
      data: { title: string; textContent: string; byline: string }
      isSocialMedia: boolean
    }

export class CrawlWorkflow extends WorkflowEntrypoint<Env, CrawlWorkflowParams> {
  async run(event: WorkflowEvent<CrawlWorkflowParams>, step: WorkflowStep) {
    initializeCore()
    const currentContainer = container.clone()
    const ctxManager = new ContextManager(this.ctx, this.env)

    const hashids = new Hashid(this.env, event.payload.userId)
    ctxManager.setUserInfo(event.payload.userId, event.payload.enUserId, '', event.payload.userLang)
    ctxManager.setHashIds(hashids)
    if (event.payload.eventContext) ctxManager.set(EVENT_CONTEXT_KEY, event.payload.eventContext)
    ctxManager.set('snapshotCaptureRevision', event.payload.captureRevision)
    ctxManager.set('useWebxtract', event.payload.useWebxtract)
    initializeInfrastructure(ctxManager, currentContainer)

    if (event.payload.fork) {
      const service = currentContainer.resolve(BookmarkForkService)
      const job = event.payload.fork
      let copied: boolean | undefined
      try {
        copied = await step.do('copy-fork', { retries: { limit: 2, delay: '1 second', backoff: 'constant' }, timeout: '5 minutes' }, () =>
          service.execute(ctxManager, event.payload.bookmarkId, job)
        )
      } catch (error) {
        await step.do('fail-fork', () => service.failExecution(event.payload.bookmarkId, job))
        throw error
      }
      if (copied && job.receiptTitle !== undefined) {
        try {
          await step.do('send-fork-receipt', { retries: { limit: 2, delay: '1 second', backoff: 'constant' }, timeout: '15 seconds' }, () =>
            service.deliverReceipt(ctxManager, job)
          )
        } catch {
          console.error('Fork receipt delivery failed')
        }
      }
      if (copied) {
        await step.do('vector-maintenance', () =>
          currentContainer.resolve(UrlParserHandler).processVectorMaintenance(ctxManager, { userId: event.payload.userId, bookmarkId: event.payload.bookmarkId })
        )
      }
      return
    }

    const bookmarkService = currentContainer.resolve(BookmarkService)
    const labService = currentContainer.resolve(LabService)
    const crawlService = currentContainer.resolve(CrawlService)
    const urlParserHandler = currentContainer.resolve(UrlParserHandler)
    const telegramBotSvc = currentContainer.resolve(TelegramBotService)
    const alertBot = currentContainer.resolve(SlaxAlertBotClient)

    const { url, bookmarkId, userId, callbackChatId, callbackOriginMessageId, ignoreGenerateTag, inlineContent } = event.payload
    const isPublisher = isPublisherUser(this.env, userId)
    const hostname = (() => {
      try {
        return new URL(url).hostname || 'unknown'
      } catch {
        return 'unknown'
      }
    })()

    const userBookmark = await bookmarkService.getUserBookmark(bookmarkId, userId)
    if (!userBookmark) throw new NonRetryableError(`user_bookmark not found: bookmark=${bookmarkId} user=${userId}`)
    const userBookmarkUuid = userBookmark.uuid
    if (event.payload.skipParse) {
      const stored = await bookmarkService.getBookmarkById(bookmarkId)
      if (!stored || stored.status !== queueStatus.SUCCESS) return
      if (event.payload.repairPdfMetadata)
        await step.do('repair-pdf-metadata', { retries: { limit: 2, delay: '5 seconds', backoff: 'constant' }, timeout: '5 minutes' }, () =>
          bookmarkService.repairCachedPdfMetadata(ctxManager, stored)
        )
      let maintenanceError: unknown
      try {
        await step.do('vector-maintenance', () => urlParserHandler.processVectorMaintenance(ctxManager, { userId, bookmarkId }))
      } catch (error) {
        maintenanceError = error
      }
      await step.do('post-processing', { retries: { limit: 2, delay: '5 seconds', backoff: 'constant' }, timeout: '10 minutes' }, async () => {
        const cached = await bookmarkService.getBookmarkTitleAndTextContentTry(bookmarkId)
        if (!cached) return
        await urlParserHandler.processContentPostProcessing(
          ctxManager,
          {
            id: `cached_${bookmarkId}`,
            info: {
              userId,
              bookmarkId,
              targetUrl: stored.target_url,
              resource: '',
              parserType: parserType.SERVER_FETCH_PARSE,
              privateUser: stored.private_user,
              skipParse: true,
              ignoreGenerateTag: ignoreGenerateTag ?? false,
              callback: callbackType.NOT_CALLBACK,
              importTaskId: event.payload.importTaskId
            }
          },
          cached
        )
      })
      if (maintenanceError) throw maintenanceError
      return
    }
    if (!event.payload.captureRevision) {
      const revision = await step.do('legacy-capture-revision', async () => {
        const raw = await bookmarkService.getBookmarkById(bookmarkId)
        if (!raw || !['pending', 'pending_retry'].includes(raw.status)) return null
        return raw.updated_at.toISOString()
      })
      if (!revision) return
      ctxManager.set('snapshotCaptureRevision', revision)
    }

    const claimed = await step.do('claim-capture', () => crawlService.claimCapture(ctxManager, bookmarkId))
    if (!claimed) return

    const alertFailure = (scope: string, meta: Record<string, unknown>) =>
      crawlService.pushBookmarkFailureAlert(userId, scope, meta).catch(e => console.error(`alertFailure ${scope} failed: ${e}`))

    const assertUrlCaptureAllowed = async (targetUrl: string) => {
      try {
        await labService.assertUrlAllowed(ctxManager, targetUrl)
      } catch (error) {
        if (error instanceof MultiLangError && error.name === ErrorName.LAB_FEATURE_DISABLED) throw new NonRetryableError(`url_lab_disabled:${error.getMessage}`)
        throw error
      }
    }

    const trackStep = async <T>(stepName: string, fn: () => Promise<T>, deferJavaScriptNotice = false): Promise<T> => {
      try {
        const result = await fn()
        await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, stepName, 'success')
        return result
      } catch (err) {
        if (deferJavaScriptNotice && err instanceof JavaScriptNoticeError && err.retryInBrowser) throw err
        await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, stepName, 'failed', err instanceof Error ? err.message : String(err), ctxManager)
        if (err instanceof WebxtractParseError || (stepName === 'inline_content' && err instanceof JavaScriptNoticeError)) throw new NonRetryableError(err.message)
        throw err
      }
    }

    const fetchRegular = (targetUrl: string, mode?: 'zyte-browser-only') =>
      trackStep('zyte_fetching', async () => {
        try {
          return mode ? await crawlService.fetchRegular(ctxManager, targetUrl, mode) : await crawlService.fetchRegular(ctxManager, targetUrl)
        } catch (error) {
          if (error instanceof MissingArticleOriginError) throw new NonRetryableError(error.message)
          throw error
        }
      })

    console.log(`Crawl workflow started for bookmark ${bookmarkId} with URL: ${url}`)

    // 预解析/抓取/保存内容
    let fetched: FetchedPayload | undefined
    try {
      const initial = await step.do(
        'fetch',
        {
          retries: { limit: 2, delay: '1 minute' as const, backoff: 'constant' as const },
          timeout: '5 minutes'
        },
        async (): Promise<FetchedPayload | JavaScriptBrowserRetry> => {
          if (!(await crawlService.ownsCapture(ctxManager, bookmarkId))) throw new NonRetryableError('Capture revision superseded')
          await assertUrlCaptureAllowed(url)
          const stored = await bookmarkService.getBookmarkById(bookmarkId)
          if (stored?.content_key?.startsWith('pdf/body/')) {
            if (!(await bookmarkService.capturePdf(ctxManager, bookmarkId, userBookmarkUuid, url))) throw new Error('Stored PDF could not be acquired')
            return { kind: 'pdf', resolvedUrl: url, isSocialMedia: false, publishedRevision: ctxManager.get('snapshotPublishedRevision') }
          }
          // 检查是否已有内容
          const existingData = await bookmarkService.getBookmarkTitleAndTextContentTry(bookmarkId)
          if (existingData?.privateUser === 0) {
            await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'content_fetch_cached', 'success')
            return {
              kind: 'shortCircuit',
              resolvedUrl: url,
              data: { title: existingData.title, textContent: existingData.textContent, byline: existingData.byline },
              isSocialMedia: false
            }
          }

          if (isPublisher && inlineContent?.trim()) {
            const route = detectRoute(url)
            const { document } = parseHTML(inlineContent)
            const root = document.documentElement
            const suppliedArticle = root?.localName === 'html' && root.getAttribute('data-slax-publisher') === 'article'
            if (
              route === 'weixin' ||
              route === 'twitter' ||
              route === 'twitter_article' ||
              (suppliedArticle && route !== 'youtube' && !new URL(url).pathname.toLowerCase().endsWith('.pdf') && !classifyPodcastUrl(url))
            ) {
              const { data, hasMedia } = await trackStep('inline_content', async () => {
                const saved = await crawlService.savePublisherHtml(ctxManager, document, url, bookmarkId, userBookmarkUuid)
                if (!saved) throw new NonRetryableError('Publisher HTML needs a title and readable text or media')
                return saved
              })
              return { kind: 'parsed', resolvedUrl: url, data, isSocialMedia: isSocialMediaRoute(route) || (route === 'weixin' && hasMedia && data.textContent.length < 15) }
            }
          }
          const resolvedUrl = await crawlService.resolveShortLink(ctxManager, url)
          if (resolvedUrl !== url) {
            console.log(`Resolved short link: ${url} -> ${resolvedUrl}`)
            await assertUrlCaptureAllowed(resolvedUrl)
          }

          const route = detectRoute(resolvedUrl)
          if (route === 'regular') {
            try {
              if (await bookmarkService.capturePdf(ctxManager, bookmarkId, userBookmarkUuid, resolvedUrl))
                return { kind: 'pdf', resolvedUrl, isSocialMedia: false, publishedRevision: ctxManager.get('snapshotPublishedRevision') }
            } catch (error) {
              if (error instanceof MultiLangError && error.name === ErrorName.LAB_FEATURE_DISABLED) throw new NonRetryableError(`pdf_lab_disabled:${error.getMessage}`)
              throw error
            }
          }
          if (inlineContent && route === 'regular') {
            const fetchRes = { content: inlineContent, url: resolvedUrl, title: '' }
            const result = await trackStep('inline_content', () => crawlService.parseAndSaveContent(ctxManager, fetchRes, bookmarkId, userBookmarkUuid))
            return { kind: 'parsed', resolvedUrl, data: result, isSocialMedia: false }
          }

          // Podcast episodes, only for readers with the Labs switch on. Everyone else, and links that
          // turn out not to be an episode (a feed without audio), keep the normal page route.
          if (route === 'regular' && classifyPodcastUrl(resolvedUrl)) {
            if (!(await labService.isEnabled(userId, PODCAST_LAB))) {
              // The seed migration turns the switch on for accounts that already save podcasts; this
              // line keeps the silent-page fallback visible for anyone who still has it off.
              console.log(`Podcast link saved as a page for bookmark ${bookmarkId}: podcast Labs is off`)
            } else if (await crawlService.keepsAnnotatedBody(ctxManager, bookmarkId)) {
              // Marks anchor to the current body, so a recapture keeps it. No page is fetched, and the
              // claimed capture is released as success below, the same as a cached body.
              console.log(`Podcast recapture kept the annotated body of bookmark ${bookmarkId}`)
              const textContent = stored?.content_md_key ? (await bookmarkService.getBookmarkContent(stored.content_md_key)) || '' : ''
              return { kind: 'shortCircuit', resolvedUrl, data: { title: stored?.title ?? '', textContent, byline: stored?.byline ?? '' }, isSocialMedia: true }
            } else {
              const info = await trackStep('podcast_fetching', () => crawlService.fetchPodcastData(resolvedUrl, ctxManager))
              if (info) {
                const result = await trackStep('podcast_parsing', () => crawlService.parseAndSavePodcast(ctxManager, info, bookmarkId, userBookmarkUuid))
                return { kind: 'parsed', resolvedUrl, data: result, isSocialMedia: true, podcast: true }
              }
            }
          }

          switch (route) {
            case 'toutiao': {
              const data = await trackStep('toutiao_fetching', () => crawlService.fetchToutiaoData(ctxManager, resolvedUrl))
              const result = await trackStep('parsing', () => crawlService.parseAndSaveToutiao(ctxManager, data, bookmarkId, userBookmarkUuid))
              return { kind: 'parsed', resolvedUrl: data.canonicalUrl, data: result, isSocialMedia: false }
            }
            case 'twitter':
            case 'twitter_article': {
              const data = await trackStep('twitter_fetching', () => crawlService.fetchTwitterData(ctxManager, resolvedUrl))
              return { kind: data.kind === 'article' ? 'twitter_article' : 'twitter', resolvedUrl, data, isSocialMedia: true }
            }
            case 'xhs': {
              const data = await trackStep('xiaohongshu_fetching', () => crawlService.fetchXhsData(this.env, resolvedUrl))
              return { kind: 'xhs', resolvedUrl, data, isSocialMedia: true }
            }
            case 'weibo': {
              const data = await trackStep('weibo_fetching', () => crawlService.fetchWeiboData(this.env, resolvedUrl))
              return { kind: 'weibo', resolvedUrl, data, isSocialMedia: true }
            }
            case 'reddit': {
              const data = await trackStep('reddit_fetching', () => crawlService.fetchRedditData(this.env, resolvedUrl))
              return { kind: 'reddit', resolvedUrl, data, isSocialMedia: true }
            }
            case 'zhihu': {
              const data = await trackStep('zhihu_fetching', () => crawlService.fetchZhihuData(this.env, resolvedUrl)).catch(err => {
                if (err instanceof ZhihuCaptureUnavailableError) {
                  throw new NonRetryableError(`zhihu_capture_unavailable:${err.message}`)
                }
                throw err
              })
              return { kind: 'zhihu', resolvedUrl, data, isSocialMedia: true }
            }
            case 'weixin': {
              const data = await trackStep('weixin_fetching', () => crawlService.fetchWeixin(ctxManager, resolvedUrl)).catch(err => {
                if (err instanceof MultiLangError) {
                  if (err.name === ErrorName.WEIXIN_ENV_ABNORMAL || err.name === ErrorName.DAJIALA_ARTICLE_UNAVAILABLE) {
                    throw new NonRetryableError(`weixin_business_terminal:${err.name}:${err.message}`)
                  }
                }
                throw err
              })

              // 图片流视为社媒：跳过 soft404 与内容校验（tikhub 用字段、legacy 用原始 HTML 特征）
              const isImageShower = data.source === 'tikhub' ? isWeixinImageShower(data.content) : isWeixinLegacyImageShower(data.fetchRes.content)
              const result = await trackStep('parsing', () => crawlService.parseAndSaveWeixin(ctxManager, data, resolvedUrl, bookmarkId, userBookmarkUuid))
              return { kind: 'parsed', resolvedUrl, data: result, isSocialMedia: isImageShower }
            }
            case 'youtube': {
              const normalized = normalizeYoutubeUrl(resolvedUrl)
              const fetched = await trackStep('youtube_fetching', () => crawlService.fetchYoutubeData(ctxManager, normalized))
              const result = await trackStep('youtube_parsing', () => crawlService.parseAndSaveYoutube(ctxManager, fetched, normalized, bookmarkId, userBookmarkUuid))
              return { kind: 'parsed', resolvedUrl: normalized, data: result, isSocialMedia: true }
            }
            default: {
              const fetchRes = await fetchRegular(resolvedUrl)
              const canRetryNotice = !fetchRes.targetErrorStatus && !shouldUseZyteBrowserHtml(resolvedUrl)
              try {
                const result = await trackStep('parsing', () => crawlService.parseAndSaveContent(ctxManager, fetchRes, bookmarkId, userBookmarkUuid, 'initial'), canRetryNotice)
                return { kind: 'parsed', resolvedUrl, data: result, isSocialMedia: false }
              } catch (err) {
                if (!(err instanceof JavaScriptNoticeError)) throw err
                if (!canRetryNotice || !err.retryInBrowser) {
                  const outcome = fetchRes.targetErrorStatus
                    ? 'source_error'
                    : !err.retryInBrowser
                      ? 'unrecognized_notice'
                      : fetchRes.rawFallbackAfterBrowserFailure
                        ? 'browser_unavailable'
                        : 'already_rendered'
                  console.warn({
                    event: 'capture_js_notice',
                    hostname: new URL(resolvedUrl).hostname,
                    textLength: err.textLength,
                    outcome,
                    targetStatus: fetchRes.targetErrorStatus
                  })
                  throw new NonRetryableError(err.message)
                }
                return { kind: 'retry_js_notice', resolvedUrl, textLength: err.textLength }
              }
            }
          }
        }
      )
      if (initial.kind === 'retry_js_notice') {
        // Checkpoint the initial result so a persistent shell cannot replay the paid browser request.
        fetched = await step.do('retry-js-notice-in-browser', { retries: { limit: 0, delay: '1 second' }, timeout: '5 minutes' }, async (): Promise<FetchedPayload> => {
          if (!(await crawlService.ownsCapture(ctxManager, bookmarkId))) throw new NonRetryableError('Capture revision superseded')
          const fields = { event: 'capture_js_notice', hostname: new URL(initial.resolvedUrl).hostname, textLength: initial.textLength }
          console.info({ ...fields, outcome: 'retry_started' })
          try {
            const page = await fetchRegular(initial.resolvedUrl, 'zyte-browser-only')
            const data = await trackStep('parsing', () => crawlService.parseAndSaveContent(ctxManager, page, bookmarkId, userBookmarkUuid, 'retry'))
            console.info({ ...fields, outcome: 'recovered', renderedTextLength: data.textContent.trim().replace(/\s+/g, ' ').length })
            return { kind: 'parsed', resolvedUrl: initial.resolvedUrl, data, isSocialMedia: false }
          } catch (err) {
            if (err instanceof JavaScriptNoticeError) console.warn({ ...fields, outcome: 'still_notice', noticeTextLength: err.textLength })
            else console.warn({ ...fields, outcome: 'retry_failed' })
            throw err
          }
        })
      } else {
        fetched = initial
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      console.error(`Crawl workflow fetch failed for bookmark ${bookmarkId}: ${errMsg}`)

      if (!(await crawlService.setCaptureStatus(ctxManager, bookmarkId, queueStatus.FAILED))) return

      const scope = err instanceof NonRetryableError && !errMsg.startsWith('zhihu_capture_unavailable:') ? 'workflow_fetch.business_terminal' : 'workflow_fetch.exhausted'
      if (!['pdf_lab_disabled:', 'url_lab_disabled:', 'article_origin_unavailable:'].some(prefix => errMsg.startsWith(prefix)))
        await alertFailure(scope, {
          bookmark_id: bookmarkId,
          url,
          domain: hostname,
          user_id: userId,
          error: errMsg
        })
      // 导入追踪：fetch 失败
      if (event.payload.importTaskId) {
        await bookmarkService.updateBookmarkImportRelationStatus(userId, bookmarkId, event.payload.importTaskId, 2).catch(e => console.error(`import relation update failed: ${e}`))
        const importService = currentContainer.resolve(ImportService)
        await importService.incrImportTask(ctxManager, userId, event.payload.importTaskId, 0, 1).catch(e => console.error(`import incr failed: ${e}`))
      }

      throw err
    }

    let crawlResult: CrawlResult | undefined

    if (fetched.kind === 'pdf') {
      const stored = await bookmarkService.getBookmarkById(bookmarkId)
      crawlResult = {
        publishedRevision: fetched.publishedRevision,
        title: stored?.title || '',
        textContent: stored?.content_md_key ? (await bookmarkService.getBookmarkContent(stored.content_md_key)) || '' : '',
        byline: ''
      }
    } else if (fetched.kind === 'shortCircuit') {
      const publishedRevision = await step.do('release-cached-capture', () => crawlService.setCaptureStatus(ctxManager, bookmarkId, queueStatus.SUCCESS))
      if (!publishedRevision) return
      // bookmark 已有内容，跳过 parse
      crawlResult = {
        title: fetched.data.title,
        textContent: fetched.data.textContent,
        byline: fetched.data.byline,
        siteName: '',
        publishedRevision
      }
    } else if (fetched.kind === 'parsed') {
      // dajiala/regular 已在 fetch step 内完成 parse+save
      crawlResult = fetched.data
    } else {
      // 社交媒体路由：数据体积小，安全拆步
      try {
        crawlResult = await step.do(
          'parse',
          {
            retries: { limit: 1, delay: '1 second' as const },
            timeout: '3 minutes'
          },
          async (): Promise<CrawlResult> => {
            if (!fetched) throw new NonRetryableError('fetch payload missing')
            try {
              switch (fetched.kind) {
                case 'twitter':
                case 'twitter_article':
                  return await crawlService.parseAndSaveTwitter(ctxManager, fetched.data, bookmarkId, userBookmarkUuid)
                case 'xhs':
                  return await crawlService.parseAndSaveXhs(ctxManager, fetched.data, fetched.resolvedUrl, bookmarkId, userBookmarkUuid)
                case 'weibo':
                  return await crawlService.parseAndSaveWeibo(ctxManager, fetched.data, fetched.resolvedUrl, bookmarkId, userBookmarkUuid)
                case 'reddit':
                  return await crawlService.parseAndSaveReddit(ctxManager, fetched.data, fetched.resolvedUrl, bookmarkId, userBookmarkUuid)
                case 'zhihu':
                  return await crawlService.parseAndSaveZhihu(ctxManager, fetched.data, fetched.resolvedUrl, bookmarkId, userBookmarkUuid)
                default:
                  throw new NonRetryableError(`unexpected kind in parse step: ${(fetched as any).kind}`)
              }
            } catch (err) {
              if (err instanceof NonRetryableError) throw err
              const errMsg = err instanceof Error ? err.message : String(err)
              await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'parsing', 'failed', errMsg, ctxManager)
              throw new NonRetryableError(`parse_failed:${errMsg}`)
            }
          }
        )
        await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'parsing', 'success')
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err)
        console.error(`Crawl workflow parse failed for bookmark ${bookmarkId}: ${errMsg}`)

        if (!(await crawlService.setCaptureStatus(ctxManager, bookmarkId, queueStatus.FAILED))) return
        await alertFailure('workflow_parse.error', {
          bookmark_id: bookmarkId,
          url,
          domain: hostname,
          user_id: userId,
          error: errMsg
        })

        // 导入追踪：parse 失败
        if (event.payload.importTaskId) {
          await bookmarkService
            .updateBookmarkImportRelationStatus(userId, bookmarkId, event.payload.importTaskId, 2)
            .catch(e => console.error(`import relation update failed: ${e}`))
          const importService = currentContainer.resolve(ImportService)
          await importService.incrImportTask(ctxManager, userId, event.payload.importTaskId, 0, 1).catch(e => console.error(`import incr failed: ${e}`))
        }

        throw err
      }
    }
    // 软404检测（仅非社交媒体来源）
    const isSocialMedia = fetched.isSocialMedia
    let isSoft404 = false
    if (crawlResult && crawlResult.textContent && crawlResult.textContent.length < 15 && !isSocialMedia && fetched.kind !== 'pdf') {
      isSoft404 = true
      console.log(`Soft 404 detected for bookmark ${bookmarkId}: textContent length = ${crawlResult.textContent.length}`)
      await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'parsing', 'failed', `soft_404:len=${crawlResult.textContent.length}`, ctxManager)
      await alertFailure('workflow_parse.soft_404', { bookmark_id: bookmarkId, url, domain: hostname, text_content_length: crawlResult.textContent.length })
    }

    // A publisher's original publication time replaces whatever the capture route derived.
    const suppliedPublishedAt = isPublisher ? publisherPublishedTime(event.payload.publishedAt) : undefined
    if (crawlResult?.publishedRevision && suppliedPublishedAt) {
      try {
        await step.do('publisher-published-at', { retries: { limit: 2, delay: '5 seconds' as const, backoff: 'constant' as const }, timeout: '1 minute' }, () =>
          bookmarkService.applyPublisherPublishedAt(ctxManager, bookmarkId, userId, suppliedPublishedAt)
        )
      } catch (err) {
        console.error(`Publisher publication time step failed for bookmark ${bookmarkId}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    // 内容审核（omni-moderation）：前置到主流程，post-processing 必须等待其完成。
    // 命中黄网域名直接标记为色情；否则投递「标题 + 正文文本 + 前 20 张图片 URL」做分级并落库。
    // 命中（>0）：关闭分享 + 推飞书告警；审核失败不阻塞后续（默认 moderation_result=0）。
    let moderationResult: ModerationResult = ModerationResult.NORMAL
    if (crawlResult?.publishedRevision && !isSoft404) {
      try {
        const moderated = await step.do(
          'content-moderation',
          {
            retries: { limit: 2, delay: '30 seconds' as const, backoff: 'constant' as const },
            timeout: '3 minutes'
          },
          async (): Promise<ModerationResult | null> => {
            let result: ModerationResult
            if (isProhibitedContentUrl(url)) {
              result = ModerationResult.PORN
              console.log(`bookmark ${bookmarkId} url is prohibited content, mark as porn (1)`)
            } else {
              // 从 HTML 内容里提取前 20 张图片 URL（已是公网可访问的代理地址）
              let imageUrls: string[] = []
              if (crawlResult!.contentKey) {
                const htmlObj = await this.env.OSS.get(crawlResult!.contentKey)
                if (htmlObj) imageUrls = extractImageUrls(await htmlObj.text(), 20)
              }
              const moderation = new OpenAIModerationClient(this.env)
              result = await moderation.moderateContent({ title: crawlResult!.title, text: crawlResult!.textContent, imageUrls })
              console.log(`Moderation result for bookmark ${bookmarkId}: ${result} (images=${imageUrls.length})`)
            }

            const applied = await bookmarkService.updateBookmarkModerationResult(bookmarkId, result, {
              revision: new Date(crawlResult!.publishedRevision!),
              userId
            })
            if (!applied) return null

            return result
          }
        )
        if (moderated === null) return
        moderationResult = moderated
      } catch (moderationErr) {
        const errMsg = moderationErr instanceof Error ? moderationErr.message : String(moderationErr)
        console.error(`Content moderation failed for bookmark ${bookmarkId}: ${errMsg}`)
        await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'content_moderation', 'failed', errMsg, ctxManager)
      }
    }

    // Persist the policy result before retrying notification; a webhook failure must not
    // replay the guarded write with its now-consumed publication timestamp.
    if (moderationResult !== ModerationResult.NORMAL) {
      try {
        await step.do('content-moderation-alert', { retries: { limit: 2, delay: '30 seconds' as const, backoff: 'constant' as const }, timeout: '3 minutes' }, async () => {
          const isDanger = moderationResult === ModerationResult.DANGEROUS
          const header = isDanger ? '⚠️ **Content Moderation 警告**' : '🔍 **Content Moderation 提醒**'
          const label = isDanger ? '极度危险内容(2)' : '色情内容(1)'
          await alertBot.crawl.pushMessage(
            `${header}\n**级别**: ${label}\n**Title**: ${crawlResult!.title}\n**URL**: ${url}\n**处理**: 已禁止分享、仅创建者可访问` +
              (isDanger ? '（危险内容待人工确认是否删除）' : '')
          )
        })
      } catch (error) {
        console.error(`Content moderation alert failed for bookmark ${bookmarkId}: ${error}`)
      }
    }

    // 触发内容验证 workflow（fire-and-forget）；命中审核（>0）的内容跳过截图与质量校验
    if (crawlResult && !isSoft404 && crawlResult.contentKey && moderationResult === ModerationResult.NORMAL && !isPublisher) {
      try {
        await this.env.CONTENT_VALIDATION_WORKFLOW.create({
          params: {
            bookmarkId,
            userId,
            enUserId: event.payload.enUserId,
            userLang: event.payload.userLang,
            url,
            title: crawlResult.title,
            contentKey: crawlResult.contentKey,
            eventContext: event.payload.eventContext,
            ...(crawlResult.qualityReview ? { qualityReview: crawlResult.qualityReview } : {})
          } as ContentValidationWorkflowParams
        })
        console.log(`Content validation workflow triggered for bookmark ${bookmarkId}`)
      } catch (triggerErr) {
        const errMsg = triggerErr instanceof Error ? triggerErr.message : String(triggerErr)
        console.error(`Failed to trigger content validation workflow for bookmark ${bookmarkId}: ${errMsg}`)
        await alertFailure('post_processing.content_validation', { bookmark_id: bookmarkId, url, domain: hostname, error: errMsg })
      }
    }

    // YouTube AI article: queue the saver's language version and start it if the gate allows.
    // Inside a step so a workflow replay does not start it twice; failures never touch the bookmark.
    if (crawlResult && !isSoft404 && moderationResult === ModerationResult.NORMAL && fetched?.resolvedUrl && detectRoute(fetched.resolvedUrl) === 'youtube') {
      try {
        await step.do('youtube-article-trigger', { retries: { limit: 1, delay: '10 seconds' as const, backoff: 'constant' }, timeout: '1 minute' }, async () => {
          await currentContainer.resolve(YoutubeArticleService).triggerAfterCrawl(ctxManager, bookmarkId, userId, crawlResult!.title)
        })
      } catch (err) {
        console.error(`YouTube article trigger step failed for bookmark ${bookmarkId}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    // Podcast: start the transcript for a new episode, or copy a finished article into this bookmark.
    if (crawlResult && moderationResult === ModerationResult.NORMAL && fetched?.kind === 'parsed' && fetched.podcast) {
      try {
        await step.do('podcast-trigger', { retries: { limit: 1, delay: '10 seconds' as const, backoff: 'constant' }, timeout: '2 minutes' }, async () => {
          await currentContainer.resolve(PodcastService).triggerAfterCrawl(ctxManager, bookmarkId, userId)
        })
      } catch (err) {
        console.error(`Podcast trigger step failed for bookmark ${bookmarkId}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    let maintenanceError: Error | undefined
    if (crawlResult) {
      try {
        await step.do('vector-maintenance', () => urlParserHandler.processVectorMaintenance(ctxManager, { userId, bookmarkId }))
      } catch (error) {
        maintenanceError = error instanceof Error ? error : new Error(String(error))
        console.error('[vector-maintenance] crawl admission failed', { userId, bookmarkId }, maintenanceError)
      }
    }

    try {
      await step.do(
        'post-processing',
        {
          retries: { limit: 2, delay: '5 seconds' as const, backoff: 'constant' },
          timeout: '10 minutes'
        },
        async () => {
          if (fetched?.kind === 'pdf' && !crawlResult?.textContent) return
          if (!crawlResult) {
            console.error(`No crawl result available for post-processing of bookmark ${bookmarkId}`)
            return
          }

          console.log(`Crawl workflow post-processing for bookmark ${bookmarkId}`)

          !!callbackChatId && (await telegramBotSvc.initTelegramBot(ctxManager.env))
          await urlParserHandler.processContentPostProcessing(
            ctxManager,
            {
              id: `workflow_${bookmarkId}`,
              info: {
                userId,
                bookmarkId,
                targetUrl: url,
                callback: callbackChatId ? 1 : 0,
                callbackPayload: {
                  chat_id: callbackChatId,
                  origin_message_id: callbackOriginMessageId
                },
                ignoreGenerateTag: ignoreGenerateTag || isSoft404,
                parserType: parserType.SERVER_PUPPETEER_PARSE,
                privateUser: 0,
                resource: '',
                targetTitle: '',
                importTaskId: event.payload.importTaskId
              }
            },
            {
              title: crawlResult.title,
              textContent: crawlResult.textContent,
              byline: crawlResult.byline
            }
          )
        }
      )
      await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'post_processing', 'success')
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      console.error(`Post-processing failed for bookmark ${bookmarkId}: ${errMsg}`)
      await alertFailure('post_processing.failed', { bookmark_id: bookmarkId, url, domain: hostname, error: errMsg })
      await crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'post_processing', 'failed', errMsg, ctxManager)
    }

    // 导入追踪：成功
    if (event.payload.importTaskId) {
      try {
        await step.do('update-import', { retries: { limit: 2, delay: '3 seconds' as const, backoff: 'constant' }, timeout: '1 minute' }, async () => {
          const importService = currentContainer.resolve(ImportService)
          await bookmarkService.updateBookmarkImportRelationStatus(userId, bookmarkId, event.payload.importTaskId!, 1)
          await importService.incrImportTask(ctxManager, userId, event.payload.importTaskId!, 1, 0)
        })
      } catch (err) {
        console.error(`Import tracking failed for bookmark ${bookmarkId}: ${err}`)
      }
    }

    if (maintenanceError) throw maintenanceError
    if (crawlResult) {
      crawlService.sendAddBookmarkStepEvent(userId, bookmarkId, hostname, 'complete', 'success').catch(e => console.error(`track bookmark_add_complete failed: ${e}`))
    }
    console.log(`Crawl workflow completed successfully for bookmark ${bookmarkId}`)
  }
}
