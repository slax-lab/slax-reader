import { beforeEach, describe, expect, test, vi } from 'vitest'
import { BookmarkService } from '@/domain/bookmark'
import { callbackType } from '@/infra/queue/queueClient'

const userId = 7
const bookmarkId = 11
const targetUrl = 'https://example.com/article'

function createService() {
  const createBookmarkBase = vi.fn().mockResolvedValue({ id: bookmarkId, private_user: userId, updated_at: new Date() })
  const bookmarkRepo = { getBookmark: vi.fn().mockResolvedValue(null) }
  const bookmarkData = {
    getBookmark: vi.fn().mockResolvedValue(null),
    updateUserTagsDisplay: vi.fn().mockResolvedValue([
      { id: 5, tag_name: '穿搭' },
      { id: 6, tag_name: 'clitest' }
    ]),
    upsertBookmarkTags: vi.fn().mockResolvedValue(undefined),
    touchUserTagsLastUsed: vi.fn().mockResolvedValue(undefined)
  }
  const labService = { assertUrlAllowed: vi.fn().mockResolvedValue(undefined) }
  const crawlService = { createWorkflow: vi.fn().mockResolvedValue(undefined) }
  const service = Object.create(BookmarkService.prototype) as BookmarkService
  Object.assign(service, { createBookmarkBase, bookmarkRepo, bookmarkData, labService, crawlService })
  return { service, createBookmarkBase, bookmarkRepo, bookmarkData, labService, crawlService }
}

function createCtx() {
  return { getUserId: () => userId, env: { RUN_ENV: 'prod' } } as never
}

describe('add_url bookmark tags', () => {
  beforeEach(() => vi.clearAllMocks())

  test('attaches tags supplied to addUrlBookmark as user tags', async () => {
    const { service, bookmarkData } = createService()

    await service.addUrlBookmark(createCtx(), { target_url: targetUrl, target_title: 'Article', tags: ['穿搭', 'clitest'] }, callbackType.NOT_CALLBACK)

    expect(bookmarkData.updateUserTagsDisplay).toHaveBeenCalledWith(userId, ['穿搭', 'clitest'], true, 'mine')
    expect(bookmarkData.upsertBookmarkTags).toHaveBeenCalledWith(bookmarkId, userId, [
      { id: 5, tag_name: '穿搭' },
      { id: 6, tag_name: 'clitest' }
    ], 'user')
    expect(bookmarkData.touchUserTagsLastUsed).toHaveBeenCalledWith(userId, [5, 6])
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
  })
})
