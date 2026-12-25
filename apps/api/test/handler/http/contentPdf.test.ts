import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), query: vi.fn(), read: vi.fn(), meta: vi.fn() }))
vi.mock('@/middleware/auth', () => ({ authToken: mocks.auth }))
vi.mock('@/domain/orchestrator/content', () => ({ ContentOrchestrator: class {} }))
vi.mock('@/domain/logs', () => ({ LogsService: class {} }))
vi.mock('@/domain/share', () => ({ ShareService: class {} }))
vi.mock('@/domain/bookmark', () => ({ BookmarkService: class {} }))
vi.mock('@/domain/collection', () => ({ CollectionService: class {} }))
vi.mock('@/handler/http/collectionController', () => ({ CollectionController: {} }))
vi.mock('@/middleware/requestLog', () => ({ requestLog: vi.fn() }))
vi.mock('@/di/generated/core/dependency', async () => {
  const { PRISIMA_HYPERDRIVE_CLIENT } = await import('@/const/symbol')
  const { ContentOrchestrator } = await import('@/domain/orchestrator/content')
  const { BookmarkService } = await import('@/domain/bookmark')
  return {
    initializeInfrastructure: (_ctx: unknown, scope: { registerInstance: (key: unknown, value: unknown) => void }) => {
      scope.registerInstance(PRISIMA_HYPERDRIVE_CLIENT, { $queryRaw: mocks.query })
      scope.registerInstance(ContentOrchestrator, { getContentMeta: mocks.meta })
      scope.registerInstance(BookmarkService, { getPdfResponse: mocks.read })
    }
  }
})
import { handleContentRequest } from '@/entry/core/contentHandler'
import { UnauthorizedError } from '@/const/err'

beforeEach(() => {
  vi.resetAllMocks()
  mocks.auth.mockImplementation(async ctx => {
    ctx.setUserInfo(42, 84, '', 'en')
  })
  mocks.query.mockResolvedValue([{ id: 42 }])
})
function call(method: string, headers?: HeadersInit, uuid = 'abc') {
  return handleContentRequest(new Request('https://content.internal/content/pdf?uuid=' + uuid, { method, headers }), { HASH_IDS_SALT: 'salt' } as Env, {} as ExecutionContext)
}

test.each(['GET', 'HEAD'])('forwards %s and range to the authorized PDF reader without loading metadata', async method => {
  mocks.read.mockImplementation(
    async (_ctx, _uuid, request: Request) =>
      new Response(method === 'HEAD' ? null : 'abc', {
        status: 206,
        headers: { 'Content-Type': 'application/pdf', 'Content-Range': 'bytes 0-2/10', 'Content-Length': '3', 'Cache-Control': 'private, no-store' }
      })
  )
  const response = await call(method, { Authorization: 'Bearer owner-token', Range: 'bytes=0-2' })
  expect(mocks.auth).toHaveBeenCalledOnce()
  expect(mocks.read).toHaveBeenCalledOnce()
  const [, uuid, request] = mocks.read.mock.calls[0] as [unknown, string, Request]
  expect(uuid).toBe('abc')
  expect(request.method).toBe(method)
  expect(request.headers.get('Range')).toBe('bytes=0-2')
  expect(response.status).toBe(206)
  expect(response.headers.get('Content-Range')).toBe('bytes 0-2/10')
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  expect(await response.text()).toBe(method === 'HEAD' ? '' : 'abc')
  expect(mocks.meta).not.toHaveBeenCalled()
})

test('rejects invalid credentials before reading the file', async () => {
  mocks.auth.mockRejectedValue(UnauthorizedError())
  expect((await call('GET', { Authorization: 'Bearer invalid' })).status).toBe(401)
  expect(mocks.read).not.toHaveBeenCalled()
  expect(mocks.meta).not.toHaveBeenCalled()
})

test('checks access again after a share is revoked', async () => {
  mocks.read.mockResolvedValueOnce(new Response('pdf')).mockResolvedValueOnce(new Response(null, { status: 404 }))
  expect((await call('GET')).status).toBe(200)
  expect((await call('GET')).status).toBe(404)
  expect(mocks.read).toHaveBeenCalledTimes(2)
  expect(mocks.meta).not.toHaveBeenCalled()
})

test('rejects missing UUID and unsupported methods', async () => {
  expect((await call('GET', undefined, '')).status).toBe(400)
  expect((await call('POST')).status).toBe(405)
  expect(mocks.read).not.toHaveBeenCalled()
})
