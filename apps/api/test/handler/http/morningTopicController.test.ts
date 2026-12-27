import { beforeEach, describe, expect, test, vi } from 'vitest'
import { MorningTopicController } from '@/handler/http/morningTopicController'
import type { MorningTopicService } from '@/domain/morningTopic'
import type { MorningTopic } from '@/utils/morningTopic'
import { ErrorName } from '@/const/err'
import { ContextManager } from '@/utils/context'

const SECRET = 'task-secret-1f4b9c'
const BUILD = '/v1/recommendations/morning-topics/build'
const MATCH = '/v1/recommendations/morning-topics/match'

const service = { build: vi.fn(), match: vi.fn(), getReader: vi.fn() }
const controller = new MorningTopicController(service as unknown as MorningTopicService)
const context = () =>
  new ContextManager({} as ExecutionContext, { VECTOR_REFRESH_SECRET: SECRET, WHITE_EMAILS: 'tester@example.test', PUBLISHER_USER_IDS: '3,4' } as unknown as Env)

const request = (path: string, body: unknown, secret: string | null = SECRET) =>
  new Request(`https://api.example.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(secret === null ? {} : { 'X-Vector-Refresh-Secret': secret }) },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  })

const both = { zh: '中', en: 'x' }
const article = (id: number) => ({
  userId: 3,
  bookmarkId: id,
  uuid: `uuid-${id}`,
  title: 'T',
  url: `https://site${id}.com/a`,
  siteName: '',
  byline: '',
  publishedAt: '2026-12-27T00:00:00.000Z',
  source: `site${id}.com`,
  language: 'en' as const,
  description: both
})
const topic = (id = 'topic'): MorningTopic => ({ id, title: both, summary: both, articles: [article(1), article(2)] })
const body = (overrides: Record<string, unknown> = {}) => ({ user_id: 7, topics: [topic()], delivered: ['https://site9.com/a'], ...overrides })
const read = async (response: Response) => (await response.json()) as { code: number; data: unknown }

beforeEach(() => {
  vi.resetAllMocks()
  service.build.mockResolvedValue({ topics: [] })
  service.match.mockResolvedValue({ topic_id: 'topic' })
  service.getReader.mockResolvedValue({ email: 'tester@example.test', lang: 'zh' })
})

describe('MorningTopicController', () => {
  test.each([
    ['build', BUILD, null],
    ['build', BUILD, 'wrong'],
    ['match', MATCH, null],
    ['match', MATCH, 'wrong']
  ] as const)('%s denies a request without the operator secret', async (action, path, secret) => {
    await expect(controller[action](context(), request(path, body(), secret))).rejects.toMatchObject({ name: ErrorName.UNAUTHORIZED })
    for (const call of Object.values(service)) expect(call).not.toHaveBeenCalled()
  })

  test('build uses the configured publishers and is not cached', async () => {
    const response = await controller.build(context(), request(BUILD, {}))
    expect(await read(response)).toMatchObject({ code: 200, data: { topics: [] } })
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(service.build).toHaveBeenCalledWith([3, 4])
  })

  test('build rejects parameters', async () => {
    expect((await read(await controller.build(context(), request(BUILD, { limit: 1 })))).code).not.toBe(200)
    expect(service.build).not.toHaveBeenCalled()
  })

  test('match passes the account language and is not cached', async () => {
    const response = await controller.match(context(), request(MATCH, body()))
    expect(await read(response)).toMatchObject({ code: 200, data: { topic_id: 'topic' } })
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(service.match).toHaveBeenCalledWith(7, 'zh', [topic()], ['https://site9.com/a'])
  })

  test.each([
    ['an account outside the internal list', { email: 'other@example.test', lang: 'zh' }],
    ['an unknown account', null]
  ])('match rejects %s before it reads saves', async (_name, reader) => {
    service.getReader.mockResolvedValue(reader)
    expect((await read(await controller.match(context(), request(MATCH, body())))).code).not.toBe(200)
    expect(service.match).not.toHaveBeenCalled()
  })

  test.each([
    ['an extra key', body({ extra: 1 })],
    ['a zero account', body({ user_id: 0 })],
    ['a text account', body({ user_id: '7' })],
    ['more than 20 topics', body({ topics: Array.from({ length: 21 }, (_, index) => topic(`t${index}`)) })],
    ['more than 1,000 delivered articles', body({ delivered: Array.from({ length: 1001 }, (_, index) => `https://s.com/${index}`) })],
    ['a delivered value that is not text', body({ delivered: [1] })],
    ['a delivered value that is not a URL', body({ delivered: ['uuid-9'] })],
    ['a topic without articles', body({ topics: [{ ...topic(), articles: [] }] })],
    ['a topic with one article', body({ topics: [{ ...topic(), articles: [article(1)] }] })],
    ['a topic with one source', body({ topics: [{ ...topic(), articles: [article(1), { ...article(2), source: 'site1.com' }] }] })],
    ['an article with an invalid identity', body({ topics: [{ ...topic(), articles: [{ ...article(1), bookmarkId: -1 }, article(2)] }] })],
    ['an article with an invalid URL', body({ topics: [{ ...topic(), articles: [{ ...article(1), url: 'x' }, article(2)] }] })],
    ['text that is not JSON', '{'],
    ['a list', []],
    ['more than 1 MB', JSON.stringify(body({ delivered: ['x'.repeat(1024 * 1024)] }))]
  ])('match rejects a body with %s', async (_name, value) => {
    expect((await read(await controller.match(context(), request(MATCH, value)))).code).not.toBe(200)
    expect(service.getReader).not.toHaveBeenCalled()
    expect(service.match).not.toHaveBeenCalled()
  })
})
