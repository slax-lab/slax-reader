import { publicPaperTitle } from '@/infra/external/pdfPaper'
import { parseHTML } from 'linkedom'
import { assertExternalNewsletterTarget } from '@/utils/newsletterTarget'
import { isPublisherUser, publisherPublishedTime, suppliedArticleTime } from '@/utils/publishedTime'
import { bookmarkContentType, isPdfContentKey, PDF_MAX_BYTES, pdfByteRange, pdfResponseHeaders, type PdfDescriptor, type PdfUploadResult } from '@slax-reader/contracts/pdf'
import { readPdfBody, pdfFilename, pdfHash, extractPdfText, extractPdfMetadata, hasPdfSignature, PdfSaveInProgressError } from '@/utils/pdf'
import { publicFetch } from '@/utils/publicFetch'
import type { MarkDetail } from '@slax-reader/contracts'
import type { BookmarkExportResponse, AddBookmarkRequest as addBookmarkReq, AddUrlBookmarkRequest as addUrlBookmarkReq } from '@slax-reader/contracts'
import { bookmarkPO, BookmarkRepo, queueStatus, bookmarkParsePO, AigcBatchTaskStatus, bookmarkFetchRetryStatus, bookmarkParseStatus } from '@/infra/repository/dbBookmark'
import { BucketClient } from '@/infra/repository/bucketClient'
import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import { BookmarkSearchRepo } from '@/infra/repository/dbBookmarkSearch'
import { VectorizeRepo } from '@/infra/repository/dbVectorize'
import { MarkRepo } from '@/infra/repository/dbMark'
import { UserRepo } from '@/infra/repository/dbUser'
import { callbackType, QueueClient, queueParseMessage } from '@/infra/queue/queueClient'
import { ContextManager } from '@/utils/context'
import { NotificationMessage } from '@/infra/message/notification'
import { parserType, processTargetUrl, URLPolicie } from '@/utils/urlPolicie'
import { extractYoutubeVideoId } from '@/utils/platformDetector'
import { ServerError, ErrorParam, BookmarkContentNotFoundError, BookmarkNotFoundError, CreateBookmarkFailError, UserNotFoundError, BlockTargetUrlError } from '@/const/err'
import { CrawlService } from '@/domain/crawl'
import { Hashid } from '@/utils/hashids'
import { LabService } from '@/domain/lab'
import { YoutubeArticleRepo } from '@/infra/repository/dbYoutubeArticle'
import { PodcastArticleRepo } from '@/infra/repository/dbPodcastArticle'
import { SearchService } from '@/domain/search'
import { BookmarkTag } from '@/domain/tag'
import { supportedLang } from '@/const/lang'
import type { Prisma } from '@prisma/hyperdrive-client'
import { authToken } from '@/middleware/auth'
import { randomUUID } from 'crypto'
import { selectDORegion } from '@/utils/location'
import { readerBookmarkUuid } from '@slax-reader/contracts'
import { BookmarkForkService, type CompletedFork } from './bookmarkFork'
import { MediaSnapshotService } from './mediaSnapshot'
import { BookmarkReadService } from './bookmarkRead'
import { snapshotBundleMembers } from '@/utils/snapshotBundle'
import { normalizeTagName } from '@/utils/tags'
import { forkError } from '@/utils/bookmarkForkError'
import { dispatchVectorMaintenance } from './vectorMaintenanceHooks'

type UrlBookmarkResult = number | ({ kind: 'completed'; bookmark_id: number } & Pick<CompletedFork, 'fork_receipt'>) | { id: string; info: queueParseMessage }

const isInvalidYoutubeWatch = (targetUrl: string) => {
  const url = new URL(targetUrl)
  return url.pathname === '/watch' && ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(url.hostname) && !extractYoutubeVideoId(targetUrl)
}

type ImportedFork = {
  kind: 'completed'
  bookmarkId: number
  targetUrl: string
  userId: number
  skipParse: true
  ignoreGenerateTag: true
}
type FailedImportedFork = { kind: 'failed'; targetUrl: string }

export type { BookmarkExportItem } from '@slax-reader/contracts'
export type { BookmarkExportResponse } from '@slax-reader/contracts'
export type { AddBookmarkRequest as addBookmarkReq } from '@slax-reader/contracts'
export type { AddUrlBookmarkRequest as addUrlBookmarkReq } from '@slax-reader/contracts'
export type { BookmarkExistsResponse as userBookmarkExistsResp } from '@slax-reader/contracts'

type UserBookmarkListRow = Prisma.sr_user_bookmarkGetPayload<{ include: { bookmark: true; sr_user_bookmark_tag: true } }>

export interface BookmarkDetailResp {
  bookmark_id?: number
  bookmark_user_uuid?: string
  title: string
  alias_title?: string
  host_url: string
  target_url: string
  content_icon: string
  content_cover: string
  content?: string
  content_word_count?: number
  description?: string
  byline?: string
  status: string
  created_at?: Date
  updated_at?: Date
  archived: string
  starred: string
  trashed_at: Date | null
  user_id: number
  marks: markDetail
  tags: BookmarkTag[]
  type: 'shortcut' | 'article' | 'pdf'
  overview?: string
}

export type markDetail = MarkDetail<Date>

export type MarkPathItem =
  | {
      type: 'text'
      path: string
      start: number
      end: number
    }
  | {
      type: 'image'
      path: string
    }

export type UpdateParseQueueRetryOptions =
  | { status: bookmarkFetchRetryStatus.PENDING; retryCount?: number }
  | { status: bookmarkFetchRetryStatus.SUCCESS | bookmarkFetchRetryStatus.FAILED }
  | { status: bookmarkFetchRetryStatus.PARSING; retryCount: number }

/** Older objects keep their original explicit re-save behavior. */
function titlePolicyFilename(metadata?: Record<string, string>) {
  return metadata?.titlePolicy === '1' ? metadata.filename : undefined
}

@injectable()
export class BookmarkService extends BookmarkReadService {
  private bookmarkData: BookmarkRepo
  private bucketData: LazyInstance<BucketClient>
  private userData: UserRepo

  constructor(
    @inject(BookmarkRepo) bookmarkRepo: BookmarkRepo,
    @inject(BucketClient) bucket: LazyInstance<BucketClient>,
    @inject(BookmarkSearchRepo) private bookmarkSearchRepo: BookmarkSearchRepo,
    @inject(VectorizeRepo) private dbVectorize: VectorizeRepo,
    @inject(MarkRepo) private markRepo: MarkRepo,
    @inject(UserRepo) userRepo: UserRepo,
    @inject(QueueClient) private queue: LazyInstance<QueueClient>,
    @inject(NotificationMessage) private notifyMessage: NotificationMessage,
    @inject(CrawlService) private crawlService: CrawlService,
    @inject(LabService) private labService: LabService,
    @inject(SearchService) private searchService: SearchService,
    @inject(YoutubeArticleRepo) private youtubeArticleRepo: YoutubeArticleRepo,
    @inject(PodcastArticleRepo) private podcastArticleRepo: PodcastArticleRepo,
    @inject(BookmarkForkService) private forkService: BookmarkForkService,
    @inject(MediaSnapshotService) snapshots: MediaSnapshotService
  ) {
    super(bookmarkRepo, bucket, userRepo, snapshots)
    this.bookmarkData = bookmarkRepo
    this.bucketData = bucket
    this.userData = userRepo
  }

  public getForkMetadata(ctx: ContextManager, destination: Parameters<BookmarkForkService['metadata']>[1]) {
    return this.forkService.metadata(ctx, destination)
  }

  private maintainReboundArticles(ctx: ContextManager, bookmark: { rebindings?: { userId: number; previousBookmarkId: number; bookmarkId: number }[] }) {
    for (const identity of bookmark.rebindings ?? []) {
      dispatchVectorMaintenance(ctx, { kind: 'article', mode: 'relation', userId: identity.userId, id: identity.previousBookmarkId })
    }
  }

  public async repairCachedPdfMetadata(ctx: ContextManager, bookmark: { id: number; title: string; byline: string; content_key: string }, bytes?: Uint8Array) {
    let title = bookmark.title
    let filename: string | undefined
    if (!bytes) {
      const object = await this.bucket().R2Bucket.get(bookmark.content_key)
      if (!object) throw BookmarkContentNotFoundError()
      bytes = await readPdfBody(object.body, String(object.size))
      filename = titlePolicyFilename(object.customMetadata)
    } else {
      const stored = await this.bucket().R2Bucket.head(bookmark.content_key)
      filename = titlePolicyFilename(stored?.customMetadata)
    }
    const metadata = await extractPdfMetadata(bytes, filename).catch(() => ({}) as { title?: string; author?: string })
    if ((metadata.title && metadata.title !== title) || (metadata.author && metadata.author !== bookmark.byline)) {
      title = metadata.title || title
      await this.bookmarkRepo.updatePdfMetadata(bookmark.id, { title, ...(metadata.author ? { byline: metadata.author } : {}) })
      await this.searchService.clearSearchCache(ctx, ctx.getUserId())
    }
    return title
  }

  private async processCachedBookmark(
    ctx: ContextManager,
    bookmark: { id: number; title: string; byline: string; content_key: string; target_url: string },
    ignoreGenerateTag = false,
    bytes?: Uint8Array
  ) {
    const pdf = isPdfContentKey(bookmark.content_key)
    const title = pdf && bytes ? await this.repairCachedPdfMetadata(ctx, bookmark, bytes) : bookmark.title
    await this.crawlService
      .createWorkflow(
        ctx.env,
        {
          url: bookmark.target_url,
          bookmarkId: bookmark.id,
          userId: ctx.getUserId(),
          enUserId: ctx.hashIds.encodeId(ctx.getUserId()),
          userLang: ctx.getlang() || 'en',
          ignoreGenerateTag,
          skipParse: true,
          ...(pdf && !bytes ? { repairPdfMetadata: true } : {})
        },
        3,
        ctx
      )
      .catch(error => console.error('Cached bookmark post-processing admission failed', { bookmarkId: bookmark.id }, error))
    return title
  }

  public async createBookmarkBase(options: {
    ctx: ContextManager
    targetUrl: string
    hostUrl: string
    title: string
    type: number
    icon?: string
    cover?: string
    privateUser?: number
    description?: string
    siteName?: string
    isArchive?: boolean
    importMetadata?: { savedAt?: Date; starred: boolean }
  }) {
    assertExternalNewsletterTarget(options.targetUrl)
    if (options.type === 1) {
      const urlEntity = new URL(options.targetUrl)
      const paths = urlEntity.pathname.split('/')
      if (paths.length !== 3) throw ErrorParam()

      const [_, __, code] = paths
      const res = await this.getShareCodeUsername(code)

      options.siteName = res.username
      options.title = res.title
    }
    const bookmarkPO = {
      title: options.title,
      host_url: options.hostUrl,
      target_url: options.targetUrl,
      content_icon: options.icon ?? '',
      content_cover: options.cover ?? '',
      private_user: options.privateUser || options.ctx.getUserId(),
      description: options.description ?? '',
      site_name: options.siteName ?? ''
    }

    const status = options.type === 1 ? queueStatus.SUCCESS : queueStatus.PENDING
    const bmInfo = await this.bookmarkRepo.createBookmark(bookmarkPO, status)
    if (!bmInfo) return null

    if (bmInfo.admitted === false) return bmInfo

    const [_, relation] = await Promise.all([
      this.bookmarkSearchRepo.upsertUserBookmark(options.ctx.getUserId(), bmInfo.id),
      this.bookmarkRepo.createBookmarkRelation(options.ctx.getUserId(), bmInfo.id, options.type, options.isArchive || false, options.importMetadata)
    ])

    if (relation.deleted_at) {
      await this.bookmarkRepo.updateBookmarkDeleteAt(relation.bookmark_id, options.ctx.getUserId(), false)
      await this.bookmarkRepo.updateBookmarkArchiveStatus(relation.bookmark_id, options.ctx.getUserId(), 0)
    }

    if (relation) {
      // 在数据库中增加收藏添加记录
      try {
        const changeTime = options.importMetadata ? new Date() : relation.created_at
        await this.bookmarkRepo.createBookmarkChangeLog(options.ctx.getUserId(), options.targetUrl, relation.bookmark_id, 'add', changeTime)
        options.ctx.execution.waitUntil(
          this.notifyMessage.sendBookmarkChange(options.ctx.env, {
            user_id: options.ctx.getUserId(),
            bookmark_id: options.ctx.hashIds.encodeId(relation.bookmark_id),
            created_at: changeTime,
            target_url: options.targetUrl,
            action: 'add'
          })
        )
      } catch (e) {
        console.error('create bookmark change log error:', e)
      }
    }

    await this.searchService.clearSearchCache(options.ctx, options.ctx.getUserId())

    return bmInfo
  }

  /**
   * 添加收藏
   */
  private async createInlineBookmark(
    ctx: ContextManager,
    req: addBookmarkReq
  ): Promise<number | { kind: 'completed'; bookmark_id: number } | { id: string; info: queueParseMessage }> {
    if (!req) throw ErrorParam()

    let { target_url, target_title, target_icon, taget_cover, content, description } = req
    const urlEntity = new URL(target_url)
    if (isInvalidYoutubeWatch(target_url)) throw ErrorParam()

    // 处理URL
    const urlPolicie = new URLPolicie(ctx.env, urlEntity)
    if (urlPolicie.isBlocked()) throw BlockTargetUrlError()
    target_url = processTargetUrl(urlEntity)

    const privateUser = ctx.getUserId()
    const lastBm = await this.bookmarkRepo.getBookmark(target_url, privateUser)
    if (isPdfContentKey(lastBm?.content_key)) await this.labService.assertEnabled(ctx, 'pdf')
    const publishedAt = isPublisherUser(ctx.env, privateUser) && content?.trim() ? suppliedArticleTime(content) : undefined

    const bmInfo = await this.createBookmarkBase({
      ctx,
      targetUrl: target_url,
      hostUrl: urlEntity.host,
      privateUser,
      type: urlPolicie.isUrlShortcut() ? 1 : 0,
      title: lastBm?.title ?? (urlPolicie.isServerParse() ? target_url : target_title),
      icon: lastBm?.content_icon ?? target_icon,
      cover: lastBm?.content_cover ?? taget_cover,
      description: lastBm?.description ?? description
    })
    if (!bmInfo) throw CreateBookmarkFailError()
    this.maintainReboundArticles(ctx, bmInfo)
    if (bmInfo.admitted === false) return bmInfo.id
    await this.attachUserTags(ctx, bmInfo.id, req.tag, 'mine')
    if (bmInfo.status === queueStatus.SUCCESS && !urlPolicie.isUrlShortcut()) {
      if (
        bmInfo.private_user === privateUser &&
        bmInfo.content_key?.endsWith('.html') &&
        (!bmInfo.title?.trim() || !bmInfo.site_name?.trim() || !bmInfo.byline?.trim()) &&
        content?.trim() &&
        isPublisherUser(ctx.env, privateUser)
      ) {
        const { document } = parseHTML(content)
        const root = document.documentElement
        if (root?.localName === 'html' && root.getAttribute('data-slax-publisher') === 'article') {
          await this.bookmarkRepo.fillPublisherMetadata(bmInfo.id, privateUser, {
            title: document.title.trim() || document.body.querySelector('h1')?.textContent?.trim() || target_title?.trim() || '',
            siteName: document.head.querySelector('meta[property="og:site_name"]')?.getAttribute('content')?.trim() || '',
            byline: document.head.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() || ''
          })
        }
      }
      if (bmInfo.private_user === privateUser) await this.applyPublisherPublishedAt(ctx, bmInfo.id, privateUser, publishedAt)
      await this.processCachedBookmark(ctx, bmInfo)
      return { kind: 'completed' as const, bookmark_id: bmInfo.id }
    }

    // 快捷方式不需要解析
    if (!urlPolicie.isUrlShortcut()) {
      return {
        id: bmInfo.id.toString(),
        info: {
          targetUrl: target_url,
          resource: content,
          userId: ctx.getUserId(),
          parserType: urlPolicie.getParserType(),
          bookmarkId: bmInfo.id,
          captureRevision: bmInfo.updated_at.toISOString(),
          callback: callbackType.NOT_CALLBACK,
          ignoreGenerateTag: false,
          privateUser: bmInfo.private_user,
          targetTitle: target_title ?? '',
          skipParse: false,
          ...(publishedAt ? { publishedAt: publishedAt.toISOString() } : {})
        }
      }
    }

    return bmInfo.id
  }

  /**
   * 批量添加URL收藏
   */
  public async batchAddUrlBookmark(ctx: ContextManager, req: addUrlBookmarkReq[]) {
    const batchMessage: (queueParseMessage | ImportedFork | FailedImportedFork)[] = []

    for (const item of req) {
      if (!item.target_url || item.target_url === '') continue

      let res: queueParseMessage | ImportedFork | FailedImportedFork | null
      try {
        res = await this.addUrlBookmarkItem(ctx, item)
      } catch (error) {
        if (!readerBookmarkUuid(item.target_url, [ctx.env.FRONT_END_URL])) throw error
        console.error('Reader link import failed', error)
        res = { kind: 'failed', targetUrl: item.target_url }
      }
      if (!res) continue

      batchMessage.push(res)
    }

    return batchMessage
  }

  /**
   * Attach user-supplied tags to a freshly created bookmark.
   * `createSource` decides what a brand-new word becomes: "mine" for tags the user typed
   * themselves (add_url / CLI), "auto" for words coming from an import. Hidden words are revived.
   */
  private async attachUserTags(ctx: ContextManager, bmId: number, rawTags: unknown, createSource: 'mine' | 'auto') {
    if (!Array.isArray(rawTags)) {
      if (rawTags !== undefined && rawTags !== null) console.warn('attachUserTags: tags is not an array', { bookmarkId: bmId })
      return
    }
    const stringTags = rawTags.filter((t): t is string => typeof t === 'string')
    const normalized = stringTags.map(normalizeTagName).filter(Boolean)
    const names = [...new Set(normalized)]
    const droppedNonString = rawTags.length - stringTags.length
    const droppedEmpty = stringTags.length - normalized.length
    if (droppedNonString > 0 || droppedEmpty > 0) {
      console.warn('attachUserTags dropped invalid tags', { bookmarkId: bmId, droppedNonString, droppedEmpty })
    }
    if (names.length < 1) return
    try {
      const tagResults = await this.bookmarkData.updateUserTagsDisplay(ctx.getUserId(), names, true, createSource)
      if (tagResults.length > 0) {
        await this.bookmarkData.upsertBookmarkTags(bmId, ctx.getUserId(), tagResults, 'user')
        await this.bookmarkData.touchUserTagsLastUsed(
          ctx.getUserId(),
          tagResults.map(t => t.id)
        )
      }
    } catch (e) {
      console.error(`attachUserTags failed for bookmark ${bmId}: ${e}`)
    }
  }

  private async createUrlBookmark(ctx: ContextManager, req: addUrlBookmarkReq, callback: callbackType, callbackPayload: any = {}): Promise<UrlBookmarkResult> {
    if (!req.target_url) throw ErrorParam()
    if (isInvalidYoutubeWatch(req.target_url)) throw ErrorParam()

    const target_url = new URL(req.target_url)
    const urlPolicie = new URLPolicie(ctx.env, target_url)

    // 检查URL策略
    let ptype = urlPolicie.getParserType()
    if (urlPolicie.isBlocked()) throw BlockTargetUrlError()
    if (ptype === parserType.CLIENT_PARSE) ptype = parserType.SERVER_PUPPETEER_PARSE

    // 处理URL
    const targetUrl = processTargetUrl(target_url)
    const privateUser = ctx.getUserId()
    const lastBm = await this.bookmarkRepo.getBookmark(targetUrl, privateUser)
    if (isPdfContentKey(lastBm?.content_key)) await this.labService.assertEnabled(ctx, 'pdf')
    const publishedAt = isPublisherUser(ctx.env, privateUser) ? publisherPublishedTime(req.published_at) : undefined

    // 创建书签
    const bmInfo = await this.createBookmarkBase({
      ctx,
      targetUrl,
      hostUrl: target_url.host,
      privateUser,
      type: urlPolicie.isUrlShortcut() ? 1 : 0,
      title: lastBm?.title ?? req.target_title ?? targetUrl,
      icon: '',
      cover: lastBm?.content_cover ?? req.thumbnail ?? '',
      description: lastBm?.description ?? req.description ?? ''
    })

    if (!bmInfo) throw CreateBookmarkFailError()
    this.maintainReboundArticles(ctx, bmInfo)
    if (bmInfo.admitted === false) return bmInfo.id
    await this.attachUserTags(ctx, bmInfo.id, req.tags, 'mine')
    if (bmInfo.status === queueStatus.SUCCESS && !urlPolicie.isUrlShortcut()) {
      if (bmInfo.private_user === privateUser) await this.applyPublisherPublishedAt(ctx, bmInfo.id, privateUser, publishedAt)
      await this.processCachedBookmark(ctx, bmInfo)
      return { kind: 'completed' as const, bookmark_id: bmInfo.id }
    }

    // 推送队列消息
    if (!urlPolicie.isUrlShortcut()) {
      return {
        id: bmInfo.id.toString(),
        info: {
          targetUrl,
          resource: '',
          parserType: ptype,
          userId: ctx.getUserId(),
          bookmarkId: bmInfo.id,
          captureRevision: bmInfo.updated_at.toISOString(),
          callback,
          callbackPayload,
          ignoreGenerateTag: false,
          privateUser: bmInfo.private_user,
          skipParse: false,
          ...(publishedAt ? { publishedAt: publishedAt.toISOString() } : {})
        }
      }
    }
    return bmInfo.id
  }

  public async getShareCodeUsername(shareCode: string) {
    const share = await this.bookmarkRepo.getBookmarkShareByShareCode(shareCode)
    if (!share) throw BookmarkNotFoundError()

    const getUser = async () => {
      const user = await this.userRepo.getInfoByUserId(share.user_id)
      if (!user) throw UserNotFoundError()
      return user
    }
    const getBookmark = async () => {
      const bm = await this.bookmarkRepo.getBookmarkById(share.bookmark_id)
      if (!bm) throw BookmarkNotFoundError()
      return bm
    }
    const [user, bm] = await Promise.all([getUser(), getBookmark()])

    return { username: user.name, title: bm.title }
  }

  /**
   * 删除收藏（跟移入垃圾箱不同，这个是从表中彻底删除收藏）
   */
  public async deleteBookmark(ctx: ContextManager, userId: number, bmId: number): Promise<string> {
    const bmRepo = this.bookmarkRepo
    const searchRepo = this.bookmarkSearchRepo

    // 删除slax_user_bookmark ， slax_user_bookmark_tag 标签数据
    const deleteUserBookmark = async () => {
      const bmInfo = await bmRepo.getUserBookmarkWithDetail(bmId, userId)
      if (!bmInfo) {
        console.log('delete user bookmark not found:', bmId, ' user:', userId)
        return null
      }

      console.log('delete user bookmark:', bmId, ' user:', userId, ' deleted_at: ', bmInfo.deleted_at, ' id: ', bmInfo.id)

      const deleteError = await bmRepo.deleteUserBookmark(bmId, userId)
      if (deleteError) throw deleteError

      const deleteDate = new Date()
      await Promise.all([
        searchRepo.deleteUserBookmark(userId, bmId),
        this.markRepo.deleteByBookmarkId(bmInfo.id),
        bmRepo.createBookmarkChangeLog(userId, bmInfo.bookmark?.target_url ?? '', bmId, 'delete', deleteDate)
      ])

      ctx.execution.waitUntil(
        this.notifyMessage.sendBookmarkChange(ctx.env, {
          user_id: userId,
          bookmark_id: new Hashid(ctx.env, userId).encodeId(bmId),
          created_at: deleteDate,
          target_url: bmInfo.bookmark?.target_url ?? '',
          action: 'delete'
        })
      )
    }

    // 判断是否需要删除slax_bookmark （根据private_user === 用户自己的id）
    // 	- 如果上一步需要删除，根据content_key、content_md_key去R2删除文件
    //  - 删除summary数据
    const deleteBookmarkContentTry = async () => {
      const bmPO = await bmRepo.deleteBookmarkTry(bmId, userId)
      if (!bmPO) {
        // bookmark is public (private_user !== userId) or not found, skip deleting sr_bookmark itself
        return null
      }

      try {
        const promiseList = [
          this.bucket().R2Bucket.delete(snapshotBundleMembers(bmPO.content_key || '') ?? [bmPO.content_key || '', bmPO.content_md_key || ''].filter(Boolean)),
          ...(isPdfContentKey(bmPO.content_key) ? [this.bucket().R2Bucket.delete(bmPO.content_key!.replace('pdf/body/', 'pdf/meta/').replace(/\.pdf$/, '.json'))] : []),
          this.bookmarkSearchRepo.deleteBookmarkRaw(bmId)
        ]

        const shard = await this.bookmarkRepo.getVectorShard(bmId)
        if (!!shard) {
          promiseList.push(this.dbVectorize.deleteVector(bmId, shard.bucket_idx))
        }
        await Promise.all(promiseList)
      } catch (error) {
        console.log('delete bookmark content key error:', bmPO)
      }
      // YouTube article ref. Only here, where the bookmark row itself is gone: a shared (pre
      // 2026-08-19) bookmark keeps its ref for the other users. The sweep removes unreferenced rows,
      // so a ref left behind would keep the video's rows and captions forever: log it on its own.
      await this.youtubeArticleRepo.unlinkBookmark(bmId).catch(error => {
        console.error(`YouTube article ref unlink failed for bookmark ${bmId}: ${error instanceof Error ? error.message : String(error)}`)
      })
      // Podcast reference; the episode and its articles are swept once no bookmark points at them
      await this.podcastArticleRepo.unlinkBookmark(bmId).catch(error => {
        console.error(`Podcast ref unlink failed for bookmark ${bmId}: ${error instanceof Error ? error.message : String(error)}`)
      })
    }

    // 删除share数据
    const deleteBookmarkShareTry = async () => {
      try {
        await bmRepo.deleteBookmarkShare(bmId, userId)
      } catch (error) {
        console.log('delete bookmark share error:', bmId, error)
      }
    }

    await deleteUserBookmark()
    dispatchVectorMaintenance(ctx, { kind: 'article', mode: 'relation', userId, id: bmId })

    ctx.execution.waitUntil(Promise.allSettled([deleteBookmarkContentTry(), deleteBookmarkShareTry()]))

    await this.searchService.clearSearchCache(ctx, userId)

    return 'ok'
  }

  /** 将收藏丢进垃圾篓  */
  public async trashBookmark(ctx: ContextManager, bmId: number): Promise<string> {
    const bmRepo = this.bookmarkRepo
    const userId = ctx.getUserId()

    await Promise.all([bmRepo.updateBookmarkDeleteAt(bmId, userId, true), bmRepo.updateBookmarkShareIsEnable(bmId, userId, false)])
    dispatchVectorMaintenance(ctx, { kind: 'article', mode: 'relation', userId, id: bmId })

    await this.searchService.clearSearchCache(ctx, userId)

    return 'ok'
  }

  /** 将收藏移出垃圾篓 */
  public async trashRevertBookmark(ctx: ContextManager, bmId: number): Promise<string> {
    const bmRepo = this.bookmarkRepo

    await Promise.all([bmRepo.updateBookmarkDeleteAt(bmId, ctx.getUserId(), false), bmRepo.updateBookmarkArchiveStatus(bmId, ctx.getUserId(), 0)])
    const bookmark = await bmRepo.getBookmarkById(bmId)
    if (bookmark?.status === queueStatus.SUCCESS) dispatchVectorMaintenance(ctx, { kind: 'article', userId: ctx.getUserId(), id: bmId })

    await this.searchService.clearSearchCache(ctx, ctx.getUserId())

    return 'ok'
  }

  /** 收藏是否存在  */
  public async bookmarkExists(ctx: ContextManager, targetUrl: string) {
    const readerUuid = readerBookmarkUuid(targetUrl, [ctx.env.FRONT_END_URL])
    if (readerUuid) {
      const destination = await this.forkService.lookup(ctx, readerUuid)
      return {
        exists: !!destination,
        bookmark_uid: destination?.uuid,
        bookmark_id: destination ? ctx.hashIds.encodeId(destination.bookmark_id) : 0,
        parse_type: parserType.CLIENT_PARSE
      }
    }
    const uUrl = new URL(targetUrl)
    const police = new URLPolicie(ctx.env, uUrl)
    if (police.isUrlShortcut()) uUrl.searchParams.forEach((value, key) => uUrl.searchParams.delete(key))

    const bmRepo = this.bookmarkRepo
    let res = await bmRepo.getBookmark(uUrl.toString(), ctx.getUserId())
    if (!res) res = await bmRepo.getBookmark(uUrl.toString(), 0)

    let relatetion
    if (res && res.bookmark_id) relatetion = await bmRepo.getUserBookmark(res.bookmark_id, ctx.getUserId())

    return {
      exists: !!relatetion,
      bookmark_id: !!res?.bookmark_id ? ctx.hashIds.encodeId(res.bookmark_id) : 0,
      bookmark_uid: relatetion?.uuid,
      parse_type: police.getParserType()
    }
  }

  /** one list row for the client: bookmark fields + user state + live tag chips */
  private mapUserBookmarkRows(ctx: ContextManager, rows: UserBookmarkListRow[]) {
    return rows
      .filter(({ bookmark }) => bookmark !== null)
      .map(({ uuid, bookmark, alias_title, archive_status, is_starred, deleted_at, type, created_at, updated_at, sr_user_bookmark_tag }) => {
        const { private_user, content_md_key, content_key, ...bookmarkWithout } = bookmark!
        return {
          ...bookmarkWithout,
          alias_title,
          id: ctx.hashIds.encodeId(bookmark!.id),
          bookmark_user_uuid: uuid,
          archived: archive_status === 1 ? 'archive' : archive_status === 2 ? 'later' : 'inbox',
          starred: is_starred ? 'star' : 'unstar',
          trashed_at: !!deleted_at ? deleted_at : undefined,
          type: bookmarkContentType(type),
          created_at,
          updated_at,
          tags: (sr_user_bookmark_tag || []).map(t => ({
            id: ctx.hashIds.encodeId(t.tag_id),
            name: t.tag_name,
            show_name: t.tag_name,
            added_by: t.source
          }))
        }
      })
  }

  /** 获取收藏列表 */
  public async bookmarkList(ctx: ContextManager, page: number, size: number, filter: string, source?: string) {
    return this.mapUserBookmarkRows(ctx, await this.bookmarkRepo.listUserBookmarks(ctx.getUserId(), (page - 1) * size, size, filter, source))
  }

  /** 按标签交集获取收藏列表 */
  public async bookmarkListByTopics(ctx: ContextManager, page: number, size: number, tagIds: number[]): Promise<bookmarkPO[]> {
    return this.mapUserBookmarkRows(ctx, await this.bookmarkRepo.listUserBookmarksByTagIds(ctx.getUserId(), tagIds, (page - 1) * size, size))
  }

  /** 根据标签ID获取收藏列表（单标签，保留给旧调用方） */
  public async bookmarkListByTopic(ctx: ContextManager, page: number, size: number, tagId: number): Promise<bookmarkPO[]> {
    return this.bookmarkListByTopics(ctx, page, size, [tagId])
  }

  public async getPdfDescriptor(contentKey: string, uuid: string, includeLayout = false): Promise<PdfDescriptor | undefined> {
    if (!isPdfContentKey(contentKey)) return
    const object = await this.bucket().R2Bucket.head(contentKey)
    if (!object) return
    const meta = object.customMetadata ?? {}
    const state = await this.bucket().R2Bucket.get(contentKey.replace('pdf/body/', 'pdf/meta/').replace(/\.pdf$/, '.json'))
    const text = state
      ? await state.json<{
          text_status: PdfDescriptor['text_status']
          pages: number
          page_sizes?: PdfDescriptor['page_sizes']
        }>()
      : { text_status: 'pending' as const, pages: 0 }
    return {
      url: `/api/content/${encodeURIComponent(uuid)}/pdf`,
      filename: meta.filename || 'document.pdf',
      size: object.size,
      document_id: meta.sha256 || '',
      source: meta.source === 'upload' ? 'upload' : 'url',
      text_status: text.text_status,
      pages: text.pages || undefined,
      ...(includeLayout && text.page_sizes?.length ? { page_sizes: text.page_sizes } : {})
    }
  }

  public async getPdfResponse(ctx: ContextManager, uuid: string, request: Request): Promise<Response> {
    const access = await this.getBookmarkReadAccess(ctx, uuid)
    const key = access?.bookmark.bookmark.content_key
    if (!key || !isPdfContentKey(key)) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } })
    const header = request.headers.get('Range')
    const object = await this.bucket().readPdf(key, request.method === 'HEAD', header)
    if (!object) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } })
    let range: ReturnType<typeof pdfByteRange>
    try {
      range = pdfByteRange(header, object.size)
    } catch {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${object.size}`, 'Cache-Control': 'private, no-store' } })
    }
    const headers = pdfResponseHeaders(object.customMetadata?.filename || 'document.pdf', object.size, range)
    const digest = object.customMetadata?.sha256
    if (digest && /^[a-f0-9]{64}$/.test(digest)) headers.ETag = `"${digest}"`
    const body = request.method !== 'HEAD' && 'body' in object ? object.body : null
    return new Response(body, { status: range ? 206 : 200, headers })
  }

  private async persistPdf(
    ctx: ContextManager,
    bookmarkId: number,
    uuid: string,
    bytes: Uint8Array,
    filename: string,
    source: 'url' | 'upload',
    extract: boolean,
    context: { existingKey?: string; acceptedTitle?: string; publicUrl?: string } = {}
  ) {
    const { existingKey } = context
    const bucket = this.bucket().R2Bucket
    const documentId = await pdfHash(bytes)
    const key = existingKey || `pdf/body/${uuid}.pdf`
    const textKey = key.replace('pdf/body/', 'text/pdf/').replace(/\.pdf$/, '.txt')
    const stateKey = key.replace('pdf/body/', 'pdf/meta/').replace(/\.pdf$/, '.json')
    const previous = await bucket.head(key)
    // PDF.js takes ownership of the input buffer. Persist it before extraction,
    // so a second 50 MiB copy is unnecessary and the original stays immutable.
    if (!previous || !existingKey) {
      const saved = await bucket.put(key, bytes, {
        httpMetadata: { contentType: 'application/pdf' },
        // Repeated saves must use the same evaluator as the original acquisition.
        customMetadata: { filename, sha256: documentId, source, titlePolicy: '1' }
      })
      // Admission owns this UUID; a retry may replace an uncommitted binary.
      if (!saved) throw new PdfSaveInProgressError()
    }
    let title = filename.replace(/\.pdf$/i, '')
    const result = extract
      ? await extractPdfText(bytes, filename)
      : {
          ...(await extractPdfMetadata(bytes, filename)),
          page_sizes: undefined,
          text: '',
          pages: 0,
          status: 'pending' as const
        }
    const accepted = context.acceptedTitle && context.acceptedTitle !== title ? context.acceptedTitle : undefined
    title = accepted || result.title || (context.publicUrl && (await publicPaperTitle(context.publicUrl))) || title
    if (result.text)
      await bucket.put(textKey, result.text, {
        httpMetadata: { contentType: 'text/plain; charset=utf-8' }
      })
    await bucket.put(stateKey, JSON.stringify({ text_status: result.status, pages: result.pages, page_sizes: result.page_sizes }), {
      httpMetadata: { contentType: 'application/json' }
    })
    const publishedRevision = await this.bookmarkRepo.completePdfBookmark(
      bookmarkId,
      {
        title,
        byline: result.author || '',
        content_key: key,
        content_md_key: result.text ? textKey : '',
        content_word_count: result.text.length,
        status: extract ? queueStatus.SUCCESS : queueStatus.PENDING,
        published_at: new Date(),
        site_name: ''
      },
      documentId,
      {
        clearForkProvenance: !existingKey,
        expectedRevision: ctx.get('snapshotCaptureRevision')
      }
    )
    ctx.set('snapshotPublishedRevision', publishedRevision?.toISOString())
    await this.searchService.clearSearchCache(ctx, ctx.getUserId())
    return title
  }

  /** Existing files are immutable so saved page anchors retain their identity. */
  public async capturePdf(ctx: ContextManager, bookmarkId: number, uuid: string, url: string): Promise<boolean> {
    const bookmark = await this.bookmarkRepo.getBookmarkById(bookmarkId)
    if (bookmark && isPdfContentKey(bookmark.content_key)) {
      const object = await this.bucket().R2Bucket.get(bookmark.content_key)
      if (!object && (bookmark.content_md_key || (await this.bucket().R2Bucket.head(bookmark.content_key.replace('pdf/body/', 'pdf/meta/').replace(/\.pdf$/, '.json')))))
        throw new Error('Stored PDF file is unavailable')
      if (object) {
        const descriptor = await this.getPdfDescriptor(bookmark.content_key, uuid)
        if (descriptor?.text_status === 'pending') {
          const bytes = await readPdfBody(object.body, String(object.size))
          await this.persistPdf(
            ctx,
            bookmarkId,
            uuid,
            bytes,
            object.customMetadata?.filename || 'document.pdf',
            object.customMetadata?.source === 'upload' ? 'upload' : 'url',
            true,
            { existingKey: bookmark.content_key, acceptedTitle: bookmark.title }
          )
        } else {
          // An explicit cached save must also repair filename titles produced by
          // older extractors, without downloading or replacing the original PDF.
          const metadata = await readPdfBody(object.body, String(object.size))
            .then(bytes => extractPdfMetadata(bytes, titlePolicyFilename(object.customMetadata)))
            .catch(() => ({}) as { title?: string; author?: string })
          const publishedRevision = await this.bookmarkRepo.completePdfBookmark(
            bookmarkId,
            {
              ...(metadata.title ? { title: metadata.title } : {}),
              ...(metadata.author ? { byline: metadata.author } : {}),
              // Leave extraction fields untouched: a concurrent workflow may
              // have completed since this bookmark snapshot was read.
              status: queueStatus.SUCCESS
            },
            object.customMetadata?.sha256 || '',
            { expectedRevision: ctx.get('snapshotCaptureRevision') }
          )
          ctx.set('snapshotPublishedRevision', publishedRevision?.toISOString())
          if (metadata.title && metadata.title !== bookmark.title) await this.searchService.clearSearchCache(ctx, ctx.getUserId())
        }
        return true
      }
    }
    // Prefer the final media type, with a bounded file-signature fallback.
    let probe: Response
    try {
      probe = await publicFetch(url, {}, { maxBytes: PDF_MAX_BYTES, timeoutMs: 30_000 })
    } catch {
      return false
    }
    const mediaType = probe.headers.get('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase()
    if (!probe.ok) {
      await probe.body?.cancel()
      if (mediaType === 'application/pdf') throw new Error('PDF download failed')
      return false
    }
    const isPdfMime = mediaType === 'application/pdf'
    const reader = probe.body?.getReader()
    const prefix = new Uint8Array(1024)
    let prefixSize = 0
    try {
      while (reader && !isPdfMime && prefixSize < prefix.length) {
        const chunk = await reader.read()
        if (chunk.done) break
        const count = Math.min(chunk.value.length, prefix.length - prefixSize)
        prefix.set(chunk.value.subarray(0, count), prefixSize)
        prefixSize += count
        if (hasPdfSignature(prefix.subarray(0, prefixSize))) break
      }
    } finally {
      await reader?.cancel().catch(() => {})
      reader?.releaseLock()
    }
    if (!isPdfMime && !hasPdfSignature(prefix.subarray(0, prefixSize))) return false
    await this.labService.assertEnabled(ctx, 'pdf')
    const response = await publicFetch(url, {}, { maxBytes: PDF_MAX_BYTES, timeoutMs: 60_000 })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error('PDF download failed')
    }
    const bytes = await readPdfBody(response.body, response.headers.has('Content-Encoding') ? null : response.headers.get('Content-Length'))
    const path = new URL(response.url || url).pathname.split('/').pop() || 'document.pdf'
    let name = path
    try {
      name = decodeURIComponent(path)
    } catch {}
    if (!/\.pdf$/i.test(name)) name += '.pdf'
    await this.persistPdf(ctx, bookmarkId, bookmark?.content_key.match(/^pdf\/body\/([^/]+)\.pdf$/)?.[1] ?? uuid, bytes, pdfFilename(name), 'url', true, { publicUrl: url })
    return true
  }

  public async uploadPdf(ctx: ContextManager, request: Request): Promise<PdfUploadResult> {
    await this.labService.assertEnabled(ctx, 'pdf')
    let filename: string
    let publishedAt: Date | undefined
    try {
      const params = new URL(request.url).searchParams
      filename = pdfFilename(params.get('filename') || 'document.pdf')
      publishedAt = isPublisherUser(ctx.env, ctx.getUserId()) ? publisherPublishedTime(params.get('published_at')) : undefined
    } catch {
      throw ErrorParam()
    }
    let bytes: Uint8Array
    try {
      bytes = await readPdfBody(request.body, request.headers.get('Content-Length'))
    } catch {
      throw ErrorParam()
    }
    const hash = await pdfHash(bytes)
    const target = `slax-pdf://${ctx.getUserId()}/${hash}`
    const bookmark = await this.createBookmarkBase({ ctx, targetUrl: target, hostUrl: '', title: filename.replace(/\.pdf$/i, ''), type: 2, privateUser: ctx.getUserId() })
    if (!bookmark) throw CreateBookmarkFailError()
    if (bookmark.admitted === false) throw new PdfSaveInProgressError()
    const relation = await this.bookmarkRepo.getUserBookmarkWithDetail(bookmark.id, ctx.getUserId())
    if (!relation) throw BookmarkNotFoundError()
    if (bookmark.status === queueStatus.SUCCESS) {
      await this.applyPublisherPublishedAt(ctx, bookmark.id, ctx.getUserId(), publishedAt)
      const title = await this.processCachedBookmark(ctx, bookmark, true, bytes)
      return { bookmark_id: ctx.hashIds.encodeId(bookmark.id), bookmark_uid: relation.uuid, title }
    }
    ctx.set('snapshotCaptureRevision', bookmark.updated_at.toISOString())
    if (!(await this.crawlService.claimCapture(ctx, bookmark.id))) throw new PdfSaveInProgressError()
    let title = bookmark.title || filename.replace(/\.pdf$/i, '')
    try {
      const stored = isPdfContentKey(bookmark.content_key) && (await this.bucket().R2Bucket.head(bookmark.content_key))
      if (!stored) {
        title = await this.persistPdf(ctx, bookmark.id, bookmark.content_key.match(/^pdf\/body\/([^/]+)\.pdf$/)?.[1] ?? relation.uuid, bytes, filename, 'upload', false)
      } else {
        // Explicitly saving the same bytes also repairs older filename titles,
        // without replacing files, extraction state or the user's alias.
        const metadata = await extractPdfMetadata(bytes, titlePolicyFilename(stored.customMetadata))
        const pending = (await this.getPdfDescriptor(bookmark.content_key, relation.uuid))?.text_status === 'pending'
        const status = pending ? queueStatus.PENDING : queueStatus.SUCCESS
        if (metadata.title && metadata.title !== title) {
          title = metadata.title
          await this.bookmarkRepo.completePdfBookmark(
            bookmark.id,
            {
              title,
              ...(metadata.author ? { byline: metadata.author } : {}),
              status
            },
            hash,
            { expectedRevision: bookmark.updated_at.toISOString() }
          )
          await this.searchService.clearSearchCache(ctx, ctx.getUserId())
        } else {
          await this.bookmarkRepo.completePdfBookmark(bookmark.id, { status }, hash, { expectedRevision: bookmark.updated_at.toISOString() })
        }
      }
    } catch (error) {
      await this.crawlService.setCaptureStatus(ctx, bookmark.id, queueStatus.FAILED)
      throw error
    }
    const descriptor = await this.getPdfDescriptor(bookmark.content_key || `pdf/body/${relation.uuid}.pdf`, relation.uuid)
    if (descriptor?.text_status === 'pending') {
      const pending = await this.bookmarkRepo.getBookmarkById(bookmark.id)
      await this.crawlService.createWorkflow(
        ctx.env,
        {
          url: target,
          bookmarkId: bookmark.id,
          captureRevision: pending?.updated_at.toISOString(),
          userId: ctx.getUserId(),
          enUserId: ctx.hashIds.encodeId(ctx.getUserId()),
          userLang: ctx.get('user_lang') || 'en',
          ...(publishedAt ? { publishedAt: publishedAt.toISOString() } : {})
        },
        3,
        ctx
      )
    } else if (descriptor) {
      const completed = await this.bookmarkRepo.getBookmarkById(bookmark.id)
      if (completed?.status === queueStatus.SUCCESS) {
        await this.applyPublisherPublishedAt(ctx, bookmark.id, ctx.getUserId(), publishedAt)
        title = await this.processCachedBookmark(ctx, completed, true, bytes)
      }
    }
    return { bookmark_id: ctx.hashIds.encodeId(bookmark.id), bookmark_uid: relation.uuid, title }
  }

  public async bookmarkArchive(ctx: ContextManager, bmId: number, status: string) {
    const updateStatus = status === 'archive' ? 1 : status === 'later' ? 2 : 0
    await this.bookmarkRepo.updateBookmarkArchiveStatus(bmId, ctx.getUserId(), updateStatus)
    return null
  }

  public async bookmarkAliasTitle(ctx: ContextManager, bmId: number, alias_title: string) {
    await this.bookmarkRepo.updateBookmarkAliasTitle(bmId, ctx.getUserId(), alias_title)
  }

  public async clearExpiredTrashedBookmarkTask(ctx: ContextManager) {
    // 1. 扫表，扫描需要删除slax_user_bookmark
    // 2. 判断是否需要删除slax_bookmark （根据private_user === 用户自己的id）
    // 	-  如果上一步需要删除，根据content_key、content_md_key去R2删除文件
    // 3. 删除share数据
    // 4. 删除summary数据
    // 5. 删除comment数据
    // 6. 删除slax_user_bookmark_tag标签数据
    // 7. 可选 - 扫描内容中的图片，根据key去真删除
    const bmRepo = this.bookmarkRepo
    const bookmarks = await bmRepo.getExpiredTrashedBookmark()

    for (const bookmark of bookmarks) {
      console.log('clear expired trashed bookmark:', bookmark.bookmark_id, ' user:', bookmark.user_id)
      try {
        await this.deleteBookmark(ctx, bookmark.user_id, bookmark.bookmark_id)
      } catch (error) {
        console.error('clear expired trashed bookmark task failed:', error)
      }
    }
  }

  /**
   * 获取书签总结列表
   */
  public async getBookmarkSummaries(ctx: ContextManager, bmId: number) {
    const bmRepo = this.bookmarkRepo
    const userId = ctx.getUserId()
    const lang = ctx.getlang()

    if (!userId || !bmId || supportedLang.indexOf(lang) === -1) throw ErrorParam()

    // Empty rows are failed earlier generations; hiding them lets the client generate again
    const summaries = (await bmRepo.getBookmarkSummariesRaw(bmId, lang, userId, 6)).filter(summary => summary.content.trim().length > 0)
    const selfSummary = summaries.find(summary => summary.user_id === userId)

    return [...(selfSummary ? [selfSummary] : []), ...summaries.filter(summary => summary.user_id !== userId)].map(summary => {
      const { user_id, content, updated_at } = summary

      return {
        content,
        updated_at,
        is_self: user_id === ctx.getUserId()
      }
    })
  }

  /**
   * AI attaches vocabulary words to a bookmark. Names are resolved without touching
   * ownership or display, links are written with source "ai", last_used_at stays put.
   */
  public async tagBookmark(ctx: ContextManager, userId: number, bmId: number, tags: string[]) {
    if (tags.length < 1) return
    // a plain lookup: the bookmark may belong to several users and a name that is not in
    // this user's live vocabulary must be dropped, never created
    const rows = await this.bookmarkRepo.getUserTagsByNames(userId, tags)
    if (rows.length < 1) return
    await this.bookmarkRepo.upsertBookmarkTags(bmId, userId, rows, 'ai')
  }

  /** 更新书签解析队列重试 */
  public async updateBookmarkParseQueueRetry(bookmarkId: number, userIds: number[], options: UpdateParseQueueRetryOptions) {
    if (options.status === bookmarkFetchRetryStatus.PENDING) {
      if (options.retryCount !== undefined) {
        await Promise.allSettled(userIds.map(userId => this.bookmarkRepo.createBookmarkFetchRetry(bookmarkId, userId, options.retryCount)))
      } else {
        await this.bookmarkRepo.updateBookmarkFetchRetry(bookmarkId, {
          status: bookmarkFetchRetryStatus.PENDING
        })
      }
    } else if (options.status === bookmarkFetchRetryStatus.PARSING) {
      await this.bookmarkRepo.updateBookmarkFetchRetry(bookmarkId, {
        status: bookmarkFetchRetryStatus.PARSING,
        retry_count: options.retryCount,
        last_retry_at: new Date()
      })
    } else if ([bookmarkFetchRetryStatus.SUCCESS, bookmarkFetchRetryStatus.FAILED, bookmarkFetchRetryStatus.PARSING].indexOf(options.status) !== -1) {
      await this.bookmarkRepo.updateBookmarkFetchRetry(bookmarkId, { status: options.status })
    }
  }

  /** 检查并获取需要重试的书签 */
  public async checkAndFetchRetryBookmarks(ctx: ContextManager) {
    const bmRepo = this.bookmarkRepo

    // 找出retry表中，pending状态的书签
    const list = await bmRepo.getFilterBookmarkFetchRetries({ status: bookmarkFetchRetryStatus.PENDING })
    if (!list) {
      return
    }

    const res = list
      .map(item => {
        // 因为存在一个书签多个用户，因此涉及状态（比如重试次数）的变更和获取都给予值最高的那个来处理。
        const userIds = item.user_ids.split(',').map(id => Number(id))
        const retryCounts = item.retry_counts.split(',').map(count => Number(count))
        const maxRetryCount = Math.max(...retryCounts)

        return {
          bookmark_id: item.bookmark_id,
          user_ids: userIds,
          retry_count: maxRetryCount,
          created_at: new Date(item.created_at)
        }
      })
      .sort((a, b) => a.created_at.getTime() - b.created_at.getTime())

    if (res.length === 0) {
      return
    }

    for (const item of res) {
      const bmInfo = await bmRepo.getBookmarkById(item.bookmark_id)
      if (!bmInfo) {
        await bmRepo.updateBookmarkFetchRetry(item.bookmark_id, { status: bookmarkFetchRetryStatus.FAILED })
        continue
      }

      const target_url = new URL(bmInfo.target_url)
      const urlPolicie = new URLPolicie(ctx.env, target_url)

      if (urlPolicie.isBlocked()) {
        await bmRepo.updateBookmarkFetchRetry(item.bookmark_id, { status: bookmarkFetchRetryStatus.FAILED })
        continue
      }

      const { retry_count, user_ids } = item

      // 更新状态为QUEUEING
      await bmRepo.updateBookmarkFetchRetry(item.bookmark_id, { status: bookmarkFetchRetryStatus.QUEUEING })

      if (!urlPolicie.isUrlShortcut()) {
        await this.queue().pushRetryMessage(ctx, {
          targetUrl: bmInfo.target_url,
          resource: '',
          parserType: parserType.SERVER_PUPPETEER_PARSE,
          bookmarkId: bmInfo.id,
          captureRevision: bmInfo.updated_at.toISOString(),
          callback: callbackType.NOT_CALLBACK,
          ignoreGenerateTag: false,
          retry: { retryCount: retry_count, userIds: user_ids }
        })
      }
    }
  }

  /** 检查并覆盖失败的书签 */
  public async checkAndCoverFailBookmark(targetUrl: string, userId: number, privateUser: number) {
    const bmRepo = this.bookmarkRepo

    // 找到用户相同targetUrl下的另外一个书签（如果是公有的就去找它私有的，如果是私有的就去找它公有的）
    const res = await bmRepo.getBookmark(targetUrl, privateUser === 0 ? userId : 0)
    if (!res || !res.bookmark_id || (res.status !== bookmarkParseStatus.FAILED && res.status !== bookmarkParseStatus.PENDING)) return

    await Promise.all([bmRepo.deleteUserBookmark(res.bookmark_id, userId), this.bookmarkSearchRepo.deleteUserBookmark(userId, res.bookmark_id)])
  }

  /** 检查并填充公用书签数据 */
  async checkAndFillPublicBookmarkData(ctx: ContextManager, bookmarkId: number, targetUrl: string) {
    const bmRepo = this.bookmarkRepo

    // 根据targetUrl 查看是否有公用的书签
    const publicBookmark = await bmRepo.getBookmark(targetUrl, 0)
    if (!publicBookmark || !publicBookmark.bookmark_id || publicBookmark.status !== bookmarkParseStatus.SUCCESS) return

    // 看看用户是否已经有存了公用书签了
    const publicUserBookmark = await bmRepo.getUserBookmark(publicBookmark.bookmark_id, ctx.getUserId())
    if (publicUserBookmark) return // 已经存在了

    // 找到用户失败的书签
    const userBookmark = await bmRepo.getUserBookmark(bookmarkId, ctx.getUserId())
    if (!userBookmark) return

    // 更新用户书签中的id，指向公用书签
    await bmRepo.updateUserBookmarkBookmarkId(userBookmark.id, publicBookmark.bookmark_id)
  }

  public async getUserBookmarkByUuidWithDetail(uuid: string) {
    return await this.bookmarkRepo.getUserBookmarkByUuidWithDetail(uuid)
  }

  public async getBookmarkShareByBookmarkId(bmId: number, userId: number) {
    return await this.bookmarkRepo.getBookmarkShareByBookmarkId(bmId, userId)
  }

  public async getUserBookmarkWithDetail(userId: number, bmId: number) {
    return (await this.bookmarkRepo.getUserBookmarkWithDetail(bmId, userId)) ?? null
  }

  public async updateBookmarkStarStatus(userId: number, bmId: number, status: boolean) {
    return await this.bookmarkRepo.updateBookmarkStarStatus(bmId, userId, status)
  }

  public async updateBookmark(bmId: number, info: bookmarkParsePO) {
    const bookmark = await this.bookmarkRepo.updateBookmark(bmId, info)

    return bookmark
  }

  public async updateBookmarkStatus(bmId: number, status: queueStatus) {
    return await this.bookmarkRepo.updateBookmarkStatus(bmId, status)
  }

  public async getAllBookmarkChangesLog(ctx: ContextManager, userId: number) {
    const res = (await this.bookmarkRepo.getAllBookmarkChanges(userId)) || []

    const logs = res.map(item => ({
      target_url: item.target_url,
      bookmark_id: ctx.hashIds.encodeId(item.bookmark_id)
    }))

    const previous_sync = res.length > 0 ? res[0].created_at.getTime() : null

    return {
      logs,
      ...(previous_sync ? { previous_sync } : {})
    }
  }

  public async getPartialBookmarkChangesLog(ctx: ContextManager, userId: number, time: number) {
    const res = (await this.bookmarkRepo.getPartialBookmarkChanges(userId, time)) || []

    const previous_sync = res.length > 0 ? res[res.length - 1].created_at.getTime() : null

    const logs = res
      .slice()
      .reverse()
      .map(item => ({
        target_url: item.target_url,
        bookmark_id: ctx.hashIds.encodeId(item.bookmark_id),
        action: item.action
      }))

    return {
      logs,
      ...(previous_sync ? { previous_sync } : {})
    }
  }

  public async connectBookmarkChanges(ctx: ContextManager, request: Request, token: string) {
    await authToken(ctx, token)
    await this.userData.requireActiveUser(ctx.getUserId())

    let pushToken = String(randomUUID())
    const headers = new Headers(request.headers)
    const locationHint = selectDORegion(request)
    const doId = ctx.env.WEBSOCKET_SERVER.idFromName('global')
    const stub = ctx.env.WEBSOCKET_SERVER.get(doId, { locationHint })

    headers.set('uuid', pushToken)
    headers.set('region', locationHint)
    headers.set('user_id', ctx.getUserId().toString())
    headers.set('connect_type', 'extensions')
    console.log(`locationHint, user ${ctx.getUserId()} from ${request.cf?.country} match ${locationHint}, push uuid ${pushToken}`)

    return stub
      .fetch(
        new Request(request, {
          headers
        })
      )
      .catch(async (e: any) => {
        pushToken = ''
        console.log('fetch error', e)
        return new Response(null, { status: 500 })
      })
  }

  public getQueue(): LazyInstance<QueueClient> {
    return this.queue
  }

  private static readonly EXPORT_PAGE_SIZE = 500
  private static readonly EXPORT_CURSOR_VERSION = 1
  private static isExportCursorData(data: unknown): data is { v: number; user: number; after: number; upper: number } {
    if (!data || typeof data !== 'object') return false
    const cursor = data as Record<string, unknown>
    return Number.isInteger(cursor.v) && Number.isInteger(cursor.user) && Number.isInteger(cursor.after) && Number.isInteger(cursor.upper)
  }

  public async exportBookmarks(ctx: ContextManager, cursor: string | null): Promise<BookmarkExportResponse> {
    const userId = ctx.getUserId()
    const parsed = await this.parseExportCursor(userId, cursor)
    if (!parsed) return { items: [], next_cursor: null }

    const rows = await this.bookmarkData.listExportUserBookmarks(userId, parsed.after, parsed.upper, BookmarkService.EXPORT_PAGE_SIZE + 1)
    const hasMore = rows.length > BookmarkService.EXPORT_PAGE_SIZE
    const pageRows = hasMore ? rows.slice(0, BookmarkService.EXPORT_PAGE_SIZE) : rows

    const items: BookmarkExportResponse['items'] = pageRows.map(row => {
      if (!row.bookmark) throw new Error('Saved link has no bookmark record')
      return {
        url: row.bookmark.target_url,
        title: row.alias_title || row.bookmark.title || row.bookmark.target_url,
        tags: row.sr_user_bookmark_tag.map(tag => ({ name: tag.tag_name, source: tag.source })),
        saved_at: row.created_at.toISOString(),
        is_read: row.is_read,
        is_archived: row.archive_status === 1,
        is_starred: row.is_starred,
        type: bookmarkContentType(row.type)
      }
    })

    if (!hasMore) return { items, next_cursor: null }
    const next = this.encodeExportCursor({ user: userId, after: pageRows[pageRows.length - 1]!.id, upper: parsed.upper })
    return { items, next_cursor: next }
  }

  private encodeExportCursor(payload: { user: number; after: number; upper: number }) {
    const raw = JSON.stringify({ v: BookmarkService.EXPORT_CURSOR_VERSION, ...payload })
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  private decodeExportCursor(cursor: string) {
    const normalized = cursor.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    return JSON.parse(atob(padded))
  }

  private async parseExportCursor(userId: number, cursor: string | null): Promise<{ after: number; upper: number } | null> {
    if (cursor === null) {
      const latest = await this.bookmarkData.getLatestActiveUserBookmarkId(userId)
      if (!latest) return null
      return { after: 0, upper: latest.id }
    }

    if (!cursor) throw ErrorParam()

    let data: unknown
    try {
      data = this.decodeExportCursor(cursor)
    } catch {
      throw ErrorParam()
    }

    if (!BookmarkService.isExportCursorData(data)) throw ErrorParam()

    if (data.v !== BookmarkService.EXPORT_CURSOR_VERSION || data.user !== userId || data.after < 0 || data.upper < data.after) {
      throw ErrorParam()
    }

    return { after: data.after, upper: data.upper }
  }

  public async getStreamBookmarkContent(ctx: ContextManager, bookmarkUid: string): Promise<ReadableStream | null> {
    console.log(`[bookmark/content] user ${ctx.getUserId()} requests bookmark ${bookmarkUid}`)

    const access = await this.getBookmarkReadAccess(ctx, bookmarkUid)
    const contentKey = access?.bookmark.bookmark.content_key
    if (!contentKey || isPdfContentKey(contentKey)) return null

    const r2Object = await this.bucketData().R2Bucket.get(contentKey)
    return r2Object?.body ?? null
  }

  /**
   * 添加收藏
   */
  public async addBookmark(ctx: ContextManager, req: addBookmarkReq) {
    assertExternalNewsletterTarget(req?.target_url)
    const source = readerBookmarkUuid(req?.target_url, [ctx.env.FRONT_END_URL])
    if (source) {
      const result = await this.forkService.admit(ctx, source)
      await this.attachUserTags(ctx, result.bookmark_id, req.tag, 'mine')
      return { kind: 'completed' as const, ...result }
    }
    // Labs gate runs before any row is written; the crawl workflow starts too late to stop it
    await this.labService.assertUrlAllowed(ctx, req.target_url)
    try {
      return await this.createInlineBookmark(ctx, req)
    } catch (e) {
      console.error(`addBookmark error: ${e}`)
      throw e
    }
  }

  public async addUrlBookmarkItem(ctx: ContextManager, item: addUrlBookmarkReq): Promise<queueParseMessage | ImportedFork | null> {
    assertExternalNewsletterTarget(item?.target_url)
    const source = readerBookmarkUuid(item.target_url, [ctx.env.FRONT_END_URL])
    if (source) {
      const result = await this.forkService.fork(ctx, source, {
        savedAt: item.import_only && item.saved_at ? new Date(item.saved_at) : undefined,
        starred: item.import_only ? item.is_starred : undefined,
        archived: item.is_archive
      })
      await this.attachUserTags(ctx, result.bookmark_id, item.tags, 'auto')
      return { kind: 'completed', bookmarkId: result.bookmark_id, targetUrl: item.target_url, userId: ctx.getUserId(), skipParse: true, ignoreGenerateTag: true }
    }
    // 跳过非法的URL
    let target_url: URL
    try {
      target_url = new URL(item.target_url)
    } catch (e) {
      console.log(`addUrlBookmarkItem invalid url: ${item.target_url}, ${e}`)
      return null
    }
    if (target_url.host.includes('localhost') || target_url.host.includes('127.0.0.1')) {
      console.log(`addUrlBookmarkItem skip localhost: ${item.target_url}`)
      return null
    }

    // Imports never throw for one bad row: a Labs-gated URL is skipped like a blocked one
    try {
      await this.labService.assertUrlAllowed(ctx, item.target_url)
    } catch (e) {
      if (!LabService.isLabDisabledError(e)) throw e
      console.log(`addUrlBookmarkItem skip lab-gated url: ${item.target_url}`)
      return null
    }

    const urlPolicie = new URLPolicie(ctx.env, target_url)
    let ptype = urlPolicie.getParserType()
    if (urlPolicie.isBlocked()) return null

    // 参数处理
    const targetUrl = processTargetUrl(target_url)

    const privateUser = ctx.getUserId()
    const lastBm = await this.bookmarkData.getBookmark(targetUrl, privateUser)
    if (isPdfContentKey(lastBm?.content_key)) {
      try {
        await this.labService.assertEnabled(ctx, 'pdf')
      } catch (error) {
        if (LabService.isLabDisabledError(error)) return null
        throw error
      }
    }
    if (item.import_only && lastBm?.bookmark_id && (await this.bookmarkData.getUserBookmark(lastBm.bookmark_id, privateUser))) return null
    const bmInfo = await this.createBookmarkBase({
      ctx,
      targetUrl,
      hostUrl: target_url.host,
      privateUser,
      type: urlPolicie.isUrlShortcut() ? 1 : 0,
      title: lastBm?.title ?? item.target_title ?? targetUrl,
      icon: '',
      cover: lastBm?.content_cover ?? item.thumbnail ?? '',
      description: item.description ?? '',
      isArchive: item.is_archive ?? false,
      importMetadata: item.import_only ? { savedAt: item.saved_at ? new Date(item.saved_at) : undefined, starred: item.is_starred ?? false } : undefined
    })

    if (!bmInfo) {
      console.error(`create bookmark failed: ${item.target_url}`)
      return null
    }

    this.maintainReboundArticles(ctx, bmInfo)
    if (bmInfo.admitted === false) return null

    // 导入来的词进自动标签（用户在标签页确认后才算我的标签），关联算用户贴的，隐藏过的词恢复显示
    await this.attachUserTags(ctx, bmInfo.id, item.tags, 'auto')

    if (bmInfo.status === queueStatus.SUCCESS && !urlPolicie.isUrlShortcut()) {
      await this.processCachedBookmark(ctx, bmInfo, true)
      return { kind: 'completed', bookmarkId: bmInfo.id, targetUrl, userId: ctx.getUserId(), skipParse: true, ignoreGenerateTag: true }
    }

    return {
      targetUrl: targetUrl,
      resource: '',
      parserType: ptype === parserType.CLIENT_PARSE ? parserType.SERVER_PUPPETEER_PARSE : ptype,
      userId: ctx.getUserId(),
      bookmarkId: bmInfo.id,
      captureRevision: bmInfo.updated_at.toISOString(),
      callback: callbackType.NOT_CALLBACK,
      ignoreGenerateTag: true,
      privateUser: bmInfo.private_user,
      skipParse: item.import_only ? false : item.is_archive || false
    }
  }

  public async addUrlBookmark(ctx: ContextManager, req: addUrlBookmarkReq, callback: callbackType, callbackPayload: any = {}) {
    assertExternalNewsletterTarget(req?.target_url)
    const source = readerBookmarkUuid(req?.target_url, [ctx.env.FRONT_END_URL])
    if (source) {
      const result =
        callback === callbackType.NOT_CALLBACK
          ? await this.forkService.admit(ctx, source, req.snapshot_save === true && !req.import_only)
          : await this.forkService.fork(ctx, source)
      // 自己已保存的书签 / 已 fork 过的书签（disposition=already_saved）也要能补打标签
      await this.attachUserTags(ctx, result.bookmark_id, req.tags, 'mine')
      return { kind: 'completed' as const, ...result }
    }
    // Covers /add_url, Telegram and the CLI; the extension and iOS share go through addBookmark
    await this.labService.assertUrlAllowed(ctx, req.target_url)
    try {
      return await this.createUrlBookmark(ctx, req, callback, callbackPayload)
    } catch (e) {
      console.error(`addUrlBookmark error: ${e}`)
      throw e
    }
  }

  public async retryFailedArticle(ctx: ContextManager, bookmarkUid: string) {
    const userId = ctx.getUserId()
    const relation = await this.bookmarkRepo.getUserBookmarkByUId(bookmarkUid, userId)
    const bookmark = relation?.bookmark
    if (
      !relation ||
      !bookmark ||
      relation.deleted_at ||
      relation.forked_from_id != null ||
      relation.type !== 0 ||
      bookmark.private_user !== userId ||
      bookmark.moderation_result > 0
    ) {
      throw BookmarkNotFoundError()
    }
    if (bookmark.status !== queueStatus.FAILED) return null

    const url = bookmark.target_url
    const target = new URL(url)
    if (target.protocol !== 'http:' && target.protocol !== 'https:') throw BookmarkNotFoundError()
    const policy = new URLPolicie(ctx.env, target)
    if (policy.isBlocked()) throw BlockTargetUrlError()
    if (policy.isUrlShortcut() || readerBookmarkUuid(url, [ctx.env.FRONT_END_URL])) throw BookmarkNotFoundError()
    await this.labService.assertUrlAllowed(ctx, url)

    const revision = await this.bookmarkRepo.retryFailedCapture(bookmark.id, userId, bookmarkUid, bookmark.updated_at)
    return revision ? { url, userId, bookmarkId: bookmark.id, captureRevision: revision.toISOString() } : null
  }

  /** 获取书签标题和文本内容 */
  public async getBookmarkTitleAndTextContentTry(bookmarkId: number) {
    const bmRepo = this.bookmarkData

    const res = await bmRepo.getBookmarkById(bookmarkId)
    if (!res || res.status !== queueStatus.SUCCESS) {
      return null
    }

    const textContent = await this.getBookmarkContent(res.content_md_key)
    if (!textContent) {
      return null
    }

    return {
      title: res.title,
      textContent: textContent,
      byline: res.byline,
      privateUser: res.private_user
    }
  }

  /** Applies a publisher's original publication time to its own successful bookmark. */
  public async applyPublisherPublishedAt(ctx: ContextManager, bookmarkId: number, ownerId: number, publishedAt?: Date) {
    if (!publishedAt || !isPublisherUser(ctx.env, ownerId)) return false
    const changed = await this.bookmarkData.setOwnerPublishedAt(bookmarkId, ownerId, publishedAt)
    if (changed) await this.searchService.clearSearchCache(ctx, ownerId)
    return changed > 0
  }

  public async updateBookmarkModerationResult(bmId: number, moderationResult: number, capture?: { revision: Date; userId: number }) {
    return this.bookmarkData.updateBookmarkModerationResult(bmId, moderationResult, capture)
  }

  public async disableBookmarkShare(bmId: number, userId: number) {
    return this.bookmarkData.disableBookmarkShareUpsert(bmId, userId)
  }

  public async createBookmarkImportRelation(userId: number, bookmarkId: number, importTaskId: number) {
    return this.bookmarkData.createBookmarkImportRelation(userId, bookmarkId, importTaskId)
  }

  public async updateBookmarkImportRelationStatus(userId: number, bookmarkId: number, importTaskId: number, status: number) {
    return this.bookmarkData.updateBookmarkImportRelationStatus(userId, bookmarkId, importTaskId, status)
  }

  /** 获取导入失败的书签列表 */
  public async getImportFailedBookmarks(ctx: ContextManager, importId: number, page: number, limit: number) {
    return (await this.bookmarkData.getImportFailedBookmarks(ctx.getUserId(), importId, page, limit)).map(item => ({
      id: ctx.hashIds.encodeId(item.id),
      site_name: item.site_name,
      title: item.title,
      target_url: item.target_url
    }))
  }

  /** 批量删除导入失败的书签关系记录 */
  public async batchDeleteFailedImportBookmarkRelations(userId: number, importId: number, relationIds: number[], deleteAll: boolean) {
    let bookmarkIds: number[]

    if (deleteAll) {
      bookmarkIds = await this.bookmarkData.getAllImportBookmarkIds(userId, importId)
    } else {
      bookmarkIds = await this.bookmarkData.validateImportBookmarkIds(userId, importId, relationIds)
    }

    const deletePromises = []
    for (let i = 0; i < bookmarkIds.length; i += 50) {
      const batch = bookmarkIds.slice(i, i + 50)
      deletePromises.push(this.bookmarkData.batchDeleteBookmarksByIds(userId, batch), this.bookmarkSearchRepo.deleteUserBookmarks(userId, batch))
    }

    try {
      await Promise.all(deletePromises)
    } catch (err) {
      console.log(`batchDeleteFailedImportBookmarkRelations error: ${err}`)
      throw ServerError()
    }
  }

  public async createAigcBatchTask(userId: number, bookmarkId: number, batchId: string, taskType: string) {
    return this.bookmarkData.createAigcBatchTask(userId, bookmarkId, batchId, taskType)
  }

  public async getUnfinishedAigcBatchTasks(taskType: string) {
    return this.bookmarkData.getPendingAigcBatchTasks(taskType, 50)
  }

  public async updateAigcBatchTaskStatus(batchId: string, status: AigcBatchTaskStatus, result: string, errorMessage?: string) {
    return this.bookmarkData.updateAigcBatchTaskStatus(batchId, status, result, errorMessage)
  }

  public async updateUserBookmarkCreateAt(bmId: number, userId: number, createdAt: Date) {
    await this.bookmarkData.updateUserBookmarkCreateAt(bmId, userId, createdAt)
  }

  // 卡死检测：仅救援 pending/pending_retry 超 4 分钟（workflow 尚未接手就卡住的）
  public async detectStuckAndRetry(ctx: ContextManager) {
    const PENDING_THRESHOLD = 4
    const BATCH_LIMIT = 100
    const CONCURRENCY = 10

    const stuckList = await this.bookmarkData.findStuckBookmarks({
      pendingThresholdMinutes: PENDING_THRESHOLD,
      limit: BATCH_LIMIT
    })

    for (let i = 0; i < stuckList.length; i += CONCURRENCY) {
      const batch = stuckList.slice(i, i + CONCURRENCY)
      const results = await Promise.allSettled(batch.map(bm => this.processStuckBookmark(ctx, bm)))
      for (const r of results) {
        if (r.status === 'rejected') {
          console.error(`[detectStuckAndRetry] processStuckBookmark failed: ${r.reason}`)
        }
      }
    }
  }

  private async processStuckBookmark(
    ctx: ContextManager,
    bm: {
      id: number
      target_url: string
      status: string
      created_at: Date
      updated_at: Date
      user_id: number
    }
  ) {
    if (!['pending', 'pending_retry'].includes(bm.status)) return
    const hostname = (() => {
      try {
        return new URL(bm.target_url).hostname || 'unknown'
      } catch {
        return 'unknown'
      }
    })()

    if (!bm.user_id) {
      await this.bookmarkData.casBookmarkStatus(bm.id, bm.status as queueStatus, queueStatus.FAILED)
      return
    }

    try {
      await this.kickoffWorkflowForRetry(ctx, bm)
      await this.crawlService.sendAddBookmarkStepEvent(bm.user_id, bm.id, hostname, 'stuck_retry', 'success')
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e)
      await this.crawlService.pushBookmarkFailureAlert(bm.user_id, 'stuck.retry_failed', {
        bookmark_id: bm.id,
        url: bm.target_url,
        user_id: bm.user_id,
        error: errMsg
      })
      await this.crawlService.sendAddBookmarkStepEvent(bm.user_id, bm.id, hostname, 'stuck_retry', 'failed', errMsg)
    }
  }

  private async kickoffWorkflowForRetry(ctx: ContextManager, bm: { id: number; target_url: string; user_id: number; updated_at?: Date }) {
    assertExternalNewsletterTarget(bm.target_url)
    if (readerBookmarkUuid(bm.target_url, [ctx.env.FRONT_END_URL])) throw forkError()
    const hashids = new Hashid(ctx.env, bm.user_id)
    const enUserId = hashids.encodeId(bm.user_id)
    const userInfo = await this.userData.getUserInfo(bm.user_id)
    if (!userInfo) {
      console.error(`User not found for bookmark ${bm.id} with user_id ${bm.user_id}`)
      return
    }
    await this.crawlService.createWorkflow(ctx.env, {
      url: bm.target_url,
      bookmarkId: bm.id,
      captureRevision: bm.updated_at?.toISOString(),
      userId: bm.user_id,
      enUserId,
      userLang: userInfo.ai_lang || 'en',
      callbackChatId: 0,
      callbackOriginMessageId: 0,
      ignoreGenerateTag: false
    })
  }
}
