import { afterEach, describe, expect, test, vi } from 'vitest'
import { BookmarkController } from '@/handler/http/bookmarkController'
import { ErrorName } from '@/const/err'
import { MultiLangError } from '@/utils/multiLangError'

afterEach(() => vi.restoreAllMocks())

describe('/add failure diagnostics', () => {
  test('add start log keeps only host and path', () => {
    const logger = vi.spyOn(console, 'log').mockImplementation(() => {})
    const controller = Object.create(BookmarkController.prototype) as BookmarkController

    ;(controller as any).logAddStart(42, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&token=private')

    expect(logger).toHaveBeenCalledWith('user 42 add www.youtube.com/watch bookmark')
    expect(JSON.stringify(logger.mock.calls)).not.toContain('token')
    expect(JSON.stringify(logger.mock.calls)).not.toContain('dQw4w9WgXcQ')
  })

  test('logs the route and error category without the request URL or sensitive content', () => {
    const logger = vi.spyOn(console, 'log').mockImplementation(() => {})
    const controller = Object.create(BookmarkController.prototype) as BookmarkController
    const request = new Request('https://reader.test/v1/bookmark/add?token=private', {
      method: 'POST',
      body: JSON.stringify({ target_url: 'https://example.com/?secret=private', content: '<p>private article</p>' })
    })

    ;(controller as any).logAddFailure(request, new MultiLangError(ErrorName.ERROR_PARAM, 400, { en: 'private message' }))

    expect(logger).toHaveBeenCalledOnce()
    const output = String(logger.mock.calls[0][0])
    expect(output).toContain('route=/v1/bookmark/add')
    expect(output).toContain('method=POST')
    expect(output).toContain(`error=${ErrorName.ERROR_PARAM}`)
    expect(output).not.toContain('private')
    expect(output).not.toContain('token=')
    expect(output).not.toContain('secret=')
  })
})
