import { describe, expect, test, vi } from 'vitest'
import { BookmarkService } from '@/domain/bookmark'
import { ErrorName } from '@/const/err'
import { createMockCtx } from '@test/helpers/mockFactory'

function wire() {
  const getBookmark = vi.fn()
  const service = Object.assign(Object.create(BookmarkService.prototype), {
    bookmarkRepo: { getBookmark, createBookmark: vi.fn() }
  }) as BookmarkService
  return { service, getBookmark }
}

const create = (service: BookmarkService, target_url: string) =>
  (service as any).createInlineBookmark(createMockCtx(), { target_url, target_title: 'Video', content: '<html></html>' })

describe('YouTube watch input validation', () => {
  test.each(['https://www.youtube.com/watch', 'https://youtube.com/watch?v=short', 'https://m.youtube.com/watch?list=playlist'])(
    'rejects an invalid watch URL before repository access: %s',
    async target_url => {
      const { service, getBookmark } = wire()
      await expect(create(service, target_url)).rejects.toMatchObject({ name: ErrorName.ERROR_PARAM })
      expect(getBookmark).not.toHaveBeenCalled()
    }
  )

  test('allows a valid watch URL to reach repository access', async () => {
    const { service, getBookmark } = wire()
    getBookmark.mockRejectedValue(new Error('repository reached'))
    await expect(create(service, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')).rejects.toThrow('repository reached')
    expect(getBookmark).toHaveBeenCalledOnce()
  })

  test('rejects an invalid watch URL on /add_url before repository access', async () => {
    const getBookmark = vi.fn()
    const service = Object.assign(Object.create(BookmarkService.prototype), { bookmarkData: { getBookmark } }) as BookmarkService

    await expect((service as any).createUrlBookmark(createMockCtx(), { target_url: 'https://www.youtube.com/watch' }, 0)).rejects.toMatchObject({
      name: ErrorName.ERROR_PARAM
    })
    expect(getBookmark).not.toHaveBeenCalled()
  })

  test('allows non-watch YouTube pages without a video ID', async () => {
    const { service, getBookmark } = wire()
    getBookmark.mockRejectedValue(new Error('repository reached'))
    await expect(create(service, 'https://www.youtube.com/@example')).rejects.toThrow('repository reached')
    expect(getBookmark).toHaveBeenCalledOnce()
  })
})
