import { beforeEach, describe, expect, test, vi } from 'vitest'
import { BookmarkService } from '@/domain/bookmark'
import { callbackType } from '@/infra/queue/queueClient'

const userId = 7
const bookmarkId = 11
const targetUrl = 'https://example.com/article'
// 真实测试链接：新增数据（普通网页，走 createUrlBookmark）
const NEW_SAVE_URL = 'https://www.zhihu.com/question/2115833257485001571/answer/2116445970800063621'
// 真实测试链接：更新已有数据（Reader 书签链接，走 forkService.admit）
const EXISTING_READER_URL = 'https://r.slax.com/b/b8c7f69d-b0af-4c72-a915-86d2cabf35da'
const EXISTING_READER_UUID = 'b8c7f69d-b0af-4c72-a915-86d2cabf35da'

function createService() {
  const createBookmarkBase = vi.fn().mockResolvedValue({ id: bookmarkId, private_user: userId, updated_at: new Date() })
  const bookmarkRepo = { getBookmark: vi.fn().mockResolvedValue(null) }
  const bookmarkData = {
    getBookmark: vi.fn().mockResolvedValue(null),
    updateUserTagsDisplay: vi.fn().mockImplementation(async (_userId: number, names: string[]) =>
      names.map((tag_name, i) => ({ id: i + 5, tag_name }))
    ),
    upsertBookmarkTags: vi.fn().mockResolvedValue(undefined),
    touchUserTagsLastUsed: vi.fn().mockResolvedValue(undefined)
  }
  const labService = { assertUrlAllowed: vi.fn().mockResolvedValue(undefined) }
  const crawlService = { createWorkflow: vi.fn().mockResolvedValue(undefined) }
  const forkService = {
    admit: vi.fn().mockResolvedValue({ bookmark_uid: EXISTING_READER_UUID, bookmark_id: 88, disposition: 'already_saved' }),
    fork: vi.fn().mockResolvedValue({ bookmark_uid: EXISTING_READER_UUID, bookmark_id: 89, disposition: 'already_saved' })
  }
  const service = Object.create(BookmarkService.prototype) as BookmarkService
  Object.assign(service, { createBookmarkBase, bookmarkRepo, bookmarkData, labService, crawlService, forkService })
  return { service, createBookmarkBase, bookmarkRepo, bookmarkData, labService, crawlService, forkService }
}

function createCtx() {
  return { getUserId: () => userId, env: { RUN_ENV: 'prod', FRONT_END_URL: 'https://r.slax.com' } } as never
}

describe('add_url bookmark tags', () => {
  beforeEach(() => vi.clearAllMocks())

  test('新增数据：普通网页保存时把 tags 写成用户标签', async () => {
    const { service, bookmarkData } = createService()

    const result = await service.addUrlBookmark(createCtx(), { target_url: NEW_SAVE_URL, target_title: 'Article', tags: ['穿搭', 'clitest'] }, callbackType.NOT_CALLBACK)

    expect(result).toMatchObject({ info: { bookmarkId } })
    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['穿搭', 'clitest'], true, 'mine')
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(bookmarkId, userId, [
      { id: 5, tag_name: '穿搭' },
      { id: 6, tag_name: 'clitest' }
    ], 'user')
    expect(bookmarkData.touchUserTagsLastUsed).toHaveBeenCalledWith(userId, [5, 6])
  })

  test('更新已有数据：保存已存在的 Reader 书签链接（already_saved）时补打 tags', async () => {
    const { service, bookmarkData, forkService, createBookmarkBase } = createService()

    const result = await service.addUrlBookmark(createCtx(), { target_url: EXISTING_READER_URL, tags: ['穿搭'] }, callbackType.NOT_CALLBACK)

    expect(forkService.admit).toHaveBeenCalledWith(expect.anything(), EXISTING_READER_UUID, false)
    expect(createBookmarkBase).not.toHaveBeenCalled()
    expect(result).toMatchObject({ kind: 'completed', bookmark_uid: EXISTING_READER_UUID, bookmark_id: 88, disposition: 'already_saved' })
    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['穿搭'], true, 'mine')
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(88, userId, [
      { id: 5, tag_name: '穿搭' }
    ], 'user')
    expect(bookmarkData.touchUserTagsLastUsed).toHaveBeenCalledWith(userId, [5])
  })

  test('更新已有数据：Reader 书签链接首次 fork（created）时 tags 打到新书签', async () => {
    const { service, bookmarkData, forkService } = createService()
    forkService.admit.mockResolvedValue({ bookmark_uid: EXISTING_READER_UUID, bookmark_id: 99, disposition: 'created' })

    const result = await service.addUrlBookmark(createCtx(), { target_url: EXISTING_READER_URL, tags: ['穿搭'] }, callbackType.NOT_CALLBACK)

    expect(result).toMatchObject({ kind: 'completed', bookmark_id: 99, disposition: 'created' })
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(99, userId, [
      { id: 5, tag_name: '穿搭' }
    ], 'user')
  })

  test('更新已有数据：Reader 书签链接更新（updated）时 tags 打到对应书签', async () => {
    const { service, bookmarkData, forkService } = createService()
    forkService.admit.mockResolvedValue({ bookmark_uid: EXISTING_READER_UUID, bookmark_id: 97, disposition: 'updated' })

    const result = await service.addUrlBookmark(createCtx(), { target_url: EXISTING_READER_URL, tags: ['更新标签'] }, callbackType.NOT_CALLBACK)

    expect(result).toMatchObject({ kind: 'completed', bookmark_id: 97, disposition: 'updated' })
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(97, userId, [
      { id: 5, tag_name: '更新标签' }
    ], 'user')
  })

  test('更新已有数据：回调路径 forkService.fork 同样补打 tags', async () => {
    const { service, bookmarkData, forkService } = createService()

    await service.addUrlBookmark(createCtx(), { target_url: EXISTING_READER_URL, tags: ['穿搭'] }, callbackType.CALLBACK_TELEGRAM)

    expect(forkService.fork).toHaveBeenCalledWith(expect.anything(), EXISTING_READER_UUID)
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(89, userId, [
      { id: 5, tag_name: '穿搭' }
    ], 'user')
  })

  test('normalizes and dedupes tag names before writing', async () => {
    const { service, bookmarkData } = createService()

    await service.addUrlBookmark(createCtx(), { target_url: targetUrl, tags: ['  穿搭 ', '穿搭', '', '  ', 123 as never] }, callbackType.NOT_CALLBACK)

    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['穿搭'], true, 'mine')
  })

  test('does not touch tags when request omits or empties them', async () => {
    const { service, bookmarkData } = createService()

    await service.addUrlBookmark(createCtx(), { target_url: targetUrl, tags: [] }, callbackType.NOT_CALLBACK)
    await service.addUrlBookmark(createCtx(), { target_url: targetUrl } as never, callbackType.NOT_CALLBACK)

    expect(bookmarkData.updateUserTagsDisplay).not.toHaveBeenCalled()
    expect(bookmarkData.upsertBookmarkTags).not.toHaveBeenCalled()
    expect(bookmarkData.touchUserTagsLastUsed).not.toHaveBeenCalled()
  })

  test('keeps the bookmark even when tag writing fails', async () => {
    const { service, bookmarkData } = createService()
    bookmarkData.updateUserTagsDisplay.mockRejectedValue(new Error('tag db down'))

    const result = await service.addUrlBookmark(createCtx(), { target_url: targetUrl, tags: ['穿搭'] }, callbackType.NOT_CALLBACK)

    expect(result).toMatchObject({ info: { bookmarkId } })
    expect(bookmarkData.upsertBookmarkTags).not.toHaveBeenCalled()
  })

  test('imports still create new words as auto tags', async () => {
    const { service, bookmarkData } = createService()

    await service.addUrlBookmarkItem(createCtx(), { target_url: targetUrl, tags: ['导入词'] })

    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['导入词'], true, 'auto')
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(bookmarkId, userId, [
      { id: 5, tag_name: '导入词' }
    ], 'user')
  })

  test('imported Reader bookmark link also normalizes tags as auto', async () => {
    const { service, bookmarkData, forkService } = createService()

    await service.addUrlBookmarkItem(createCtx(), { target_url: EXISTING_READER_URL, tags: ['  导入词 ', '导入词'] })

    expect(forkService.fork).toHaveBeenCalled()
    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['导入词'], true, 'auto')
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(89, userId, [
      { id: 5, tag_name: '导入词' }
    ], 'user')
  })

  test('/add path (addBookmark) also persists its tag field', async () => {
    const { service, bookmarkData } = createService()

    await service.addBookmark(createCtx(), { target_url: targetUrl, tag: ['  补充标签 ', '补充标签'] } as never)

    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['补充标签'], true, 'mine')
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(bookmarkId, userId, [
      { id: 5, tag_name: '补充标签' }
    ], 'user')
  })

  test('logs invalid tags that were dropped before writing', async () => {
    const { service, bookmarkData } = createService()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await service.addUrlBookmark(createCtx(), { target_url: targetUrl, tags: [123, null, '  ', '穿搭'] as never }, callbackType.NOT_CALLBACK)

    expect(warn).toHaveBeenCalledWith('attachUserTags dropped invalid tags', { bookmarkId, droppedNonString: 2, droppedEmpty: 1 })
    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['穿搭'], true, 'mine')
    warn.mockRestore()
  })
})
