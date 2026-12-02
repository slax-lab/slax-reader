/**
 * /add_url Layer 12: Labs gate — a YouTube link with the switch off never creates a row
 * 来源: bookmark.ts addUrlBookmark, bookmarkAdd.ts addByUrl, bookmarkController.ts add_url
 */
import { describe, test, expect, vi } from 'vitest'

vi.mock('@/decorators/di', () => ({
  injectable: () => (target: any) => target,
  singleton: () => (target: any) => target,
  inject: () => () => undefined
}))
vi.mock('@/decorators/controller', () => ({ Controller: () => (target: any) => target }))
vi.mock('@/decorators/route', () => ({
  All: () => (_t: any, _k: string, desc: PropertyDescriptor) => desc,
  Get: () => (_t: any, _k: string, desc: PropertyDescriptor) => desc,
  Post: () => (_t: any, _k: string, desc: PropertyDescriptor) => desc
}))

import { BookmarkService } from '@/domain/bookmark'
import { BookmarkRepo } from '@/infra/repository/dbBookmark'
import { LabService } from '@/domain/lab'
import { BookmarkAddOrchestrator } from '@/domain/orchestrator/bookmarkAdd'
import { BookmarkController } from '@/handler/http/bookmarkController'
import { ErrorName, BookmarkNotFoundError } from '@/const/err'
import { forkError } from '@/utils/bookmarkForkError'
import { createMockCtx, createMockBookmarkService, createMockCrawlService, createMockRequest } from '@test/helpers/mockFactory'

const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const ARTICLE = 'https://example.com/post'

function labService(enabled: boolean) {
  const labRepo = { listByUser: vi.fn(), isEnabled: vi.fn().mockResolvedValue(enabled), upsert: vi.fn() }
  return new (LabService as any)(labRepo) as LabService
}

function wireService(enabled: boolean) {
  const createBookmarkBase = vi.fn().mockResolvedValue({ id: 11, private_user: 7, status: 'pending', updated_at: new Date('2026-10-22T00:00:00Z') })
  const bookmarkRepo = { getBookmark: vi.fn().mockResolvedValue(null) }
  const service = Object.create(BookmarkService.prototype) as BookmarkService
  Object.assign(service, { createBookmarkBase, bookmarkRepo, bookmarkData: bookmarkRepo, labService: labService(enabled) })
  return { service, createBookmarkBase }
}

describe('BookmarkService.addUrlBookmark', () => {
  test.each(['https://arxiv.org/pdf/2608.00046', 'https://example.com/paper.pdf'])('accepts %s before response-based classification even with PDF Labs off', async url => {
    const { service, createBookmarkBase } = wireService(false)
    await expect(service.addUrlBookmark(createMockCtx({ userId: 7 }), { target_url: url, tags: [] }, 0 as any)).resolves.toBeDefined()
    expect(createBookmarkBase).toHaveBeenCalled()
  })
  test('switch off → LAB_FEATURE_DISABLED before any row is written', async () => {
    const { service, createBookmarkBase } = wireService(false)
    const ctx = createMockCtx({ userId: 7 })

    await expect(service.addUrlBookmark(ctx, { target_url: YOUTUBE, tags: [] }, 0 as any)).rejects.toMatchObject({ name: ErrorName.LAB_FEATURE_DISABLED })
    expect(createBookmarkBase).not.toHaveBeenCalled()
  })

  test('switch on → saves as usual', async () => {
    const { service, createBookmarkBase } = wireService(true)
    await service.addUrlBookmark(createMockCtx({ userId: 7 }), { target_url: YOUTUBE, tags: [] }, 0 as any)
    expect(createBookmarkBase).toHaveBeenCalledWith(expect.objectContaining({ privateUser: 7 }))
  })

  test('non-YouTube link never consults the switch', async () => {
    const { service, createBookmarkBase } = wireService(false)
    await service.addUrlBookmark(createMockCtx({ userId: 7 }), { target_url: ARTICLE, tags: [] }, 0 as any)
    expect(createBookmarkBase).toHaveBeenCalled()
  })
})

describe('BookmarkService.addUrlBookmarkItem (import)', () => {
  test('imports PDF-looking links before response-based classification', async () => {
    const { service, createBookmarkBase } = wireService(false)
    expect(await service.addUrlBookmarkItem(createMockCtx({ userId: 7 }), { target_url: 'https://example.com/paper.pdf', target_title: 'Paper', tags: [] })).toBeDefined()
    expect(createBookmarkBase).toHaveBeenCalled()
  })
  test('gated URL is skipped (null) instead of throwing', async () => {
    const { service, createBookmarkBase } = wireService(false)
    const res = await service.addUrlBookmarkItem(createMockCtx({ userId: 7 }), { target_url: YOUTUBE, target_title: 'v', tags: [] })
    expect(res).toBeNull()
    expect(createBookmarkBase).not.toHaveBeenCalled()
  })
})

describe('BookmarkAddOrchestrator.addByUrl', () => {
  test('Labs error is rethrown without a Feishu alert', async () => {
    const bs = createMockBookmarkService()
    const cs = createMockCrawlService()
    const orch = new (BookmarkAddOrchestrator as any)()
    Object.assign(orch, { bookmarkService: bs, crawlService: cs })
    bs.addUrlBookmark.mockRejectedValue(labService(false).disabledError('youtube'))

    await expect(orch.addByUrl(createMockCtx(), { target_url: YOUTUBE, target_title: '', tags: [] })).rejects.toMatchObject({ name: ErrorName.LAB_FEATURE_DISABLED })
    expect(cs.pushBookmarkFailureAlert).not.toHaveBeenCalled()
  })

  test('other errors still alert', async () => {
    const bs = createMockBookmarkService()
    const cs = createMockCrawlService()
    const orch = new (BookmarkAddOrchestrator as any)()
    Object.assign(orch, { bookmarkService: bs, crawlService: cs })
    bs.addUrlBookmark.mockRejectedValue(new Error('boom'))

    await expect(orch.addByUrl(createMockCtx(), { target_url: ARTICLE, target_title: '', tags: [] })).rejects.toThrow('boom')
    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalled()
  })
})

describe('POST /v1/bookmark/add_url', () => {
  function wireController(error: unknown) {
    const orch = { addByUrl: vi.fn().mockRejectedValue(error), kickoffWorkflow: vi.fn() }
    const logs = { track: vi.fn().mockResolvedValue(undefined) }
    const ctrl = new (BookmarkController as any)()
    Object.assign(ctrl, { bookmarkAddOrchestrator: orch, logsService: logs })
    return { ctrl: ctrl as BookmarkController, logs }
  }

  test('Labs error goes out as 400 LAB_FEATURE_DISABLED with the server copy', async () => {
    const { ctrl, logs } = wireController(labService(false).disabledError('youtube'))
    const ctx = createMockCtx()

    const resp = await ctrl.handleUserAddUrlBookmarkRequest(ctx, createMockRequest({ target_url: YOUTUBE }))
    const body = await resp.json()
    expect(resp.status).toBe(400)
    expect(body).toMatchObject({ code: 400, data: 'LAB_FEATURE_DISABLED' })
    expect(body.message).toContain('Labs')
    expect(logs.track).toHaveBeenCalledWith(1, 'bookmark_add', { channel: 'add_url', status: 'lab_disabled' })
  })

  test.each([forkError(), BookmarkNotFoundError()])('preserves Reader-source error envelopes through add_url', async failure => {
    const { ctrl } = wireController(failure)
    const ctx = createMockCtx()
    ctx.env.FRONT_END_URL = 'https://reader.test'
    const resp = await ctrl.handleUserAddUrlBookmarkRequest(ctx, createMockRequest({ target_url: 'https://reader.test/b/11111111-1111-4111-8111-111111111111' }))
    expect(await resp.json()).toMatchObject({ code: failure.errCode, data: failure.name })
  })

  test('acknowledges Fork admission with the existing empty bmId and never starts another crawl', async () => {
    const { ctrl } = wireController(null)
    const orch = (ctrl as any).bookmarkAddOrchestrator
    orch.addByUrl.mockResolvedValue({ bookmarkId: 42, isShortcut: false })
    vi.spyOn(ctrl as any, 'submitBookmarkEvent').mockResolvedValue(undefined)
    const resp = await ctrl.handleUserAddUrlBookmarkRequest(createMockCtx(), createMockRequest({ target_url: 'https://reader.test/b/11111111-1111-4111-8111-111111111111' }))
    expect(resp.status).toBe(200)
    expect(await resp.json()).toMatchObject({ code: 200, data: { bmId: '' } })
    expect(orch.kickoffWorkflow).not.toHaveBeenCalled()
  })

  test('any other error is still squashed to ERROR_PARAM', async () => {
    const { ctrl } = wireController(new Error('boom'))
    const resp = await ctrl.handleUserAddUrlBookmarkRequest(createMockCtx(), createMockRequest({ target_url: ARTICLE }))
    expect((await resp.json()).data).toBe('ERROR_PARAM')
  })
})

describe('POST /v1/bookmark/add_url capture retry', () => {
  const uid = '11111111-1111-4111-8111-111111111111'
  const revision = new Date('2026-11-28T00:00:00Z')
  const originalUrl = 'https://EXAMPLE.com:443'
  const bookmark = { id: 42, private_user: 7, status: 'failed', moderation_result: 0, updated_at: revision, target_url: originalUrl }

  function wireRetry(relation: unknown, changedCount = 1) {
    const findFirst = vi.fn().mockResolvedValue(relation)
    const updateMany = vi.fn().mockResolvedValue({ count: changedCount })
    const db = { sr_bookmark: { updateMany }, sr_user_bookmark: { findFirst } }
    const repo = Object.assign(Object.create(BookmarkRepo.prototype), { prismaPg: () => db })
    const service = Object.assign(Object.create(BookmarkService.prototype), { bookmarkRepo: repo, labService: labService(false) })
    const addByUrl = vi.fn()
    const kickoffWorkflow = vi.fn().mockResolvedValue(undefined)
    const controller: BookmarkController = Object.assign(Object.create(BookmarkController.prototype), {
      bookmarkService: service,
      bookmarkAddOrchestrator: { addByUrl, kickoffWorkflow }
    })
    return { controller, findFirst, updateMany, addByUrl, kickoffWorkflow }
  }

  test('retries an owned capture by UUID at its exact stored URL and advances only that revision', async () => {
    const { controller, findFirst, updateMany, addByUrl, kickoffWorkflow } = wireRetry({ type: 0, deleted_at: null, bookmark })
    const ctx = createMockCtx({ userId: 7 })
    const response = await controller.handleUserAddUrlBookmarkRequest(ctx, createMockRequest({ retry_bookmark_uid: uid, target_url: 'https://different.test/' }))

    expect(await response.json()).toMatchObject({ code: 200, data: { bmId: '' } })
    expect(findFirst).toHaveBeenCalledWith({ where: { uuid: uid, user_id: 7 }, include: { bookmark: true } })
    const [update] = updateMany.mock.calls[0]
    expect(update).toMatchObject({
      where: { id: 42, private_user: 7, updated_at: revision, status: 'failed', userBookmarks: { some: { uuid: uid, user_id: 7, deleted_at: null, type: 0 } } },
      data: { status: 'pending_retry' }
    })
    expect(update.data.updated_at.getTime()).toBeGreaterThan(revision.getTime())
    expect(kickoffWorkflow).toHaveBeenCalledWith(ctx, { bookmarkId: 42, userId: 7, url: originalUrl, captureRevision: update.data.updated_at.toISOString() })
    expect(addByUrl).not.toHaveBeenCalled()
  })

  test.each([
    null,
    { type: 0, deleted_at: revision, bookmark },
    { type: 0, deleted_at: null, forked_from_id: 23, bookmark },
    { type: 0, deleted_at: null, bookmark: { ...bookmark, private_user: 0 } },
    { type: 0, deleted_at: null, bookmark: { ...bookmark, private_user: 8 } }
  ])(
    'does not retry an unavailable owner bookmark %j', async relation => {
      const { controller, updateMany, kickoffWorkflow } = wireRetry(relation)
      await expect(controller.handleUserAddUrlBookmarkRequest(createMockCtx({ userId: 7 }), createMockRequest({ retry_bookmark_uid: uid }))).rejects.toMatchObject({ errCode: 404 })
      expect(updateMany).not.toHaveBeenCalled()
      expect(kickoffWorkflow).not.toHaveBeenCalled()
    }
  )

  test('does not dispatch a second retry when another attempt has advanced the revision', async () => {
    const { controller, kickoffWorkflow } = wireRetry({ type: 0, deleted_at: null, bookmark }, 0)
    const response = await controller.handleUserAddUrlBookmarkRequest(createMockCtx({ userId: 7 }), createMockRequest({ retry_bookmark_uid: uid }))
    expect(response.status).toBe(200)
    expect(kickoffWorkflow).not.toHaveBeenCalled()
  })
})

describe('busy save admission', () => {
  test('an existing busy save returns its ID without a new workflow payload or timestamp mutation', async () => {
    const { service, createBookmarkBase } = wireService(true)
    const revision = new Date('2026-10-22T00:00:00Z')
    const busy = { id: 11, private_user: 7, status: 'parseing', updated_at: revision, admitted: false }
    createBookmarkBase.mockResolvedValue(busy)
    const result = await service.addUrlBookmark(createMockCtx({ userId: 7 }), { target_url: ARTICLE, tags: [] }, 0 as any)
    expect(result).toBe(11)
    expect(busy.updated_at).toBe(revision)
    expect(busy.status).toBe('parseing')
  })
})

test('busy repository admission skips relation, search, and change-log writes', async () => {
  const service = Object.create(BookmarkService.prototype) as BookmarkService
  const busy = { id: 11, status: 'parseing', updated_at: new Date('2026-10-22T00:00:00Z'), admitted: false }
  const repo = { createBookmark: vi.fn().mockResolvedValue(busy), createBookmarkRelation: vi.fn(), createBookmarkChangeLog: vi.fn(), updateBookmark: vi.fn() }
  const search = { upsertUserBookmark: vi.fn() }
  Object.assign(service, { bookmarkRepo: repo, bookmarkSearchRepo: search })
  expect(await service.createBookmarkBase({ ctx: createMockCtx(), targetUrl: ARTICLE, hostUrl: 'example.com', title: 'New title', type: 0 })).toBe(busy)
  expect(repo.createBookmarkRelation).not.toHaveBeenCalled()
  expect(repo.createBookmarkChangeLog).not.toHaveBeenCalled()
  expect(repo.updateBookmark).not.toHaveBeenCalled()
  expect(search.upsertUserBookmark).not.toHaveBeenCalled()
})
