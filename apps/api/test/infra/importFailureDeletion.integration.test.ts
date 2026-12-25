import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/hyperdrive-client'
import { BookmarkService } from '@/domain/bookmark'
import { BookmarkController } from '@/handler/http/bookmarkController'
import { BookmarkRepo } from '@/infra/repository/dbBookmark'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createMockCtx } from '@test/helpers/mockFactory'

const url = process.env.FORK_TEST_DATABASE_URL

describe.runIf(!!url)('Import failure deletion against PostgreSQL', () => {
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
  const repo = new BookmarkRepo(() => ({}) as never, () => client)
  const search = { deleteUserBookmarks: vi.fn().mockResolvedValue(0) }
  const service = Object.assign(Object.create(BookmarkService.prototype), { bookmarkData: repo, bookmarkSearchRepo: search }) as BookmarkService
  const userIds: number[] = []
  const now = new Date()

  const user = async () => {
    const row = await client.sr_user.create({ data: { email: `${crypto.randomUUID()}@import-failure.test`, created_at: now, last_login_at: now } })
    userIds.push(row.id)
    return row.id
  }

  const item = async (userId: number, importId: number, importStatus: number, status: string) => {
    const bookmark = await client.sr_bookmark.create({
      data: { target_url: `https://import-failure.test/${crypto.randomUUID()}`, status, private_user: userId, created_at: now, updated_at: now, published_at: now }
    })
    await client.sr_user_bookmark.create({ data: { user_id: userId, bookmark_id: bookmark.id, updated_at: now } })
    await client.sr_bookmark_import_relation.create({ data: { user_id: userId, bookmark_id: bookmark.id, import_id: importId, status: importStatus } })
    return bookmark.id
  }

  afterAll(async () => {
    await client.sr_bookmark_import_relation.deleteMany({ where: { user_id: { in: userIds } } })
    await client.sr_user_bookmark.deleteMany({ where: { user_id: { in: userIds } } })
    await client.sr_bookmark.deleteMany({ where: { private_user: { in: userIds } } })
    await client.sr_user.deleteMany({ where: { id: { in: userIds } } })
    await client.$disconnect()
  })

  const list = async (userId: number, importId: number, page = 1, limit = 20) =>
    (await repo.getImportFailedBookmarks(userId, importId, page, limit)).map(row => row.id)

  it('treats an empty cleanup batch as a no-op', async () => {
    expect(await repo.deleteFailedImportBookmarks(await user(), 1, [])).toEqual([])
  })

  it('stops listing a recovered save without removing it from the library or search', async () => {
    const owner = await user()
    const bookmark = await item(owner, 1, 2, 'failed')
    expect(await list(owner, 1)).toEqual([bookmark])
    await client.sr_bookmark.update({ where: { id: bookmark }, data: { status: 'success' } })
    expect.soft(await list(owner, 1)).toEqual([])
    await service.batchDeleteFailedImportBookmarkRelations(owner, 1, [], true)
    expect(await list(owner, 1)).toEqual([])
    expect(await client.sr_user_bookmark.count({ where: { user_id: owner, bookmark_id: bookmark } })).toBe(1)
    expect(search.deleteUserBookmarks).not.toHaveBeenCalledWith(owner, expect.anything())
  })

  it('stops listing a shared save in both tasks after clearing just one task', async () => {
    const owner = await user()
    const bookmark = await item(owner, 1, 2, 'failed')
    const second = { user_id: owner, bookmark_id: bookmark, import_id: 2, status: 2 }
    await client.sr_bookmark_import_relation.create({ data: second })
    expect(await list(owner, 2)).toEqual([bookmark])
    const calls = search.deleteUserBookmarks.mock.calls.length
    await service.batchDeleteFailedImportBookmarkRelations(owner, 1, [], true)
    expect(await list(owner, 1)).toEqual([])
    expect.soft(await list(owner, 2)).toEqual([])
    await service.batchDeleteFailedImportBookmarkRelations(owner, 2, [], true)
    expect(await list(owner, 2)).toEqual([])
    expect(await client.sr_bookmark_import_relation.count({ where: second })).toBe(1)
    expect(search.deleteUserBookmarks.mock.calls.slice(calls)).toEqual([[owner, [bookmark]]])
  })

  it('requires a save by the same account even for a shared bookmark ID', async () => {
    const owner = await user()
    const other = await user()
    const bookmark = await item(owner, 1, 2, 'failed')
    await client.sr_bookmark_import_relation.create({ data: { user_id: other, bookmark_id: bookmark, import_id: 1, status: 2 } })
    expect(await list(other, 1)).toEqual([])
    expect(await list(owner, 1)).toEqual([bookmark])
    expect(await list(owner, 2)).toEqual([])
  })

  it('skips a full page of historical failures before applying the limit', async () => {
    const owner = await user()
    for (let i = 0; i < 20; i++) await item(owner, 1, 2, 'success')
    const failed = await item(owner, 1, 2, 'failed')
    expect(await list(owner, 1)).toEqual([failed])
    expect(await list(owner, 1, 2)).toEqual([])
  })

  it('paginates distinct saves in ID order despite interleaved stale and duplicate rows', async () => {
    const owner = await user()
    const first = await item(owner, 1, 2, 'failed')
    await client.sr_bookmark_import_relation.create({ data: { user_id: owner, bookmark_id: first, import_id: 1, status: 2 } })
    await item(owner, 1, 2, 'success')
    const second = await item(owner, 1, 2, 'failed')
    const removed = await item(owner, 1, 2, 'failed')
    await client.sr_user_bookmark.deleteMany({ where: { user_id: owner, bookmark_id: removed } })
    await item(owner, 1, 0, 'failed')
    const third = await item(owner, 1, 2, 'failed')
    expect(await list(owner, 1, 1, 2)).toEqual([first, second])
    expect(await list(owner, 1, 2, 2)).toEqual([third])
    expect(await list(owner, 1, 3, 2)).toEqual([])
  })

  it('deletes only still-failed saves for the current import through the delete-all endpoint', async () => {
    const owner = await user()
    const other = await user()
    const first = await item(owner, 1, 1, 'success')
    const second = await item(owner, 1, 1, 'success')
    const failed = await item(owner, 1, 2, 'failed')
    const recovered = await item(owner, 1, 2, 'success')
    const pending = await item(owner, 1, 0, 'failed')
    const otherTask = await item(owner, 2, 2, 'failed')
    const otherAccount = await item(other, 1, 2, 'failed')
    const controller = Object.assign(Object.create(BookmarkController.prototype), { bookmarkService: service }) as BookmarkController
    const getFailures = async () => {
      const response = await controller.handleUserImportFailedBookmarksRequest(
        createMockCtx({ userId: owner }),
        new Request('https://import.test/v1/bookmark/import_failed?import_id=1&page=1&limit=20')
      )
      return response.json()
    }
    expect(await getFailures()).toMatchObject({ code: 200, data: [{ id: `enc_${failed}` }] })
    const response = await controller.handleUserBatchDeleteFailedBookmarksRequest(
      createMockCtx({ userId: owner }),
      new Request('https://import.test/v1/bookmark/import/batch_delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ import_id: 1, bookmark_ids: [], delete_all: true })
      })
    )
    expect(await response.json()).toMatchObject({ code: 200 })
    expect(await getFailures()).toMatchObject({ code: 200, data: [] })

    const remaining = await client.sr_user_bookmark.findMany({ where: { user_id: { in: [owner, other] } }, orderBy: { bookmark_id: 'asc' } })
    expect(remaining.map(row => row.bookmark_id)).toEqual([first, second, recovered, pending, otherTask, otherAccount])
    expect(search.deleteUserBookmarks).toHaveBeenLastCalledWith(owner, [failed])
    expect(await client.sr_bookmark_import_relation.count({ where: { user_id: owner, import_id: 1, bookmark_id: failed } })).toBe(0)
  })

  it('rejects an explicit selection containing a successful import', async () => {
    const owner = await user()
    const successful = await item(owner, 1, 1, 'success')
    const failed = await item(owner, 1, 2, 'failed')
    const calls = search.deleteUserBookmarks.mock.calls.length
    await expect(service.batchDeleteFailedImportBookmarkRelations(owner, 1, [successful, failed], false)).rejects.toMatchObject({ errCode: 400 })
    expect(await client.sr_user_bookmark.count({ where: { user_id: owner } })).toBe(2)
    expect(search.deleteUserBookmarks).toHaveBeenCalledTimes(calls)
  })

  it('rechecks when a failed candidate has succeeded before deletion', async () => {
    const owner = await user()
    const bookmark = await item(owner, 1, 2, 'failed')
    const candidates = await repo.getFailedImportBookmarkIds(owner, 1)
    expect(candidates).toEqual([bookmark])
    await client.sr_bookmark.update({ where: { id: bookmark }, data: { status: 'success' } })
    expect(await repo.deleteFailedImportBookmarks(owner, 1, candidates)).toEqual([])
    expect(await client.sr_user_bookmark.count({ where: { user_id: owner, bookmark_id: bookmark } })).toBe(1)
  })

  it('lets an in-flight retry publish before deciding whether to delete the failed candidate', async () => {
    const owner = await user()
    const bookmark = await item(owner, 1, 2, 'failed')
    const candidates = await repo.getFailedImportBookmarkIds(owner, 1)
    const name = `import_cleanup_${bookmark}`
    const cleanupClient = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, application_name: name }) })
    const cleanupRepo = new BookmarkRepo(() => ({}) as never, () => cleanupClient)
    const locked = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const publishing = client.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM sr_bookmark WHERE id = ${bookmark} FOR UPDATE`
      locked.resolve()
      await release.promise
      await tx.sr_bookmark.update({ where: { id: bookmark }, data: { status: 'success' } })
    }).catch(error => {
      locked.reject(error)
      throw error
    })

    await locked.promise
    const cleanup = cleanupRepo.deleteFailedImportBookmarks(owner, 1, candidates)
    try {
      await vi.waitFor(async () => {
        const [waiting] = await client.$queryRaw<{ waiting: boolean }[]>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity WHERE application_name = ${name} AND wait_event_type = 'Lock'
          ) AS waiting
        `
        expect(waiting?.waiting).toBe(true)
      }, { timeout: 3000 })
    } finally {
      release.resolve()
      await Promise.all([publishing, cleanup]).finally(() => cleanupClient.$disconnect())
    }
    expect(await cleanup).toEqual([])
    expect(await client.sr_user_bookmark.count({ where: { user_id: owner, bookmark_id: bookmark } })).toBe(1)
  }, 10000)

})
