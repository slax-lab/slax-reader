import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { parseTrialOptions, requestSender, runTrial } from '../../script/morning-topic-trial'
import { API_ROOT } from '../../script/root'

const SECRET = 'trial-secret-51ac'
let out: string
let logs: string[]

const text = (value: string) => ({ zh: `${value}中文`, en: `${value} English` })
const topic = (id: string) => ({
  id,
  title: text(`标题${id}`),
  summary: text(`摘要${id}`),
  articles: [1, 2].map(n => ({
    userId: 1,
    bookmarkId: n,
    uuid: `${id}-${n}`,
    title: `原文${id}-${n}`,
    url: `https://site${n}.com/${id}`,
    siteName: '',
    byline: '',
    publishedAt: '2026-12-27T00:00:00.000Z',
    source: `site${n}.com`,
    language: 'zh',
    description: text(`描述${id}-${n}`)
  }))
})
const build = () => ({
  generated_at: '2026-12-27T00:00:00.000Z',
  counts: { candidates: 30, without_vector: 1, groups: 4, declined: 1, failed: 1 },
  topics: [topic('a'), topic('b')]
})
const matched = (id: string) => ({
  topic_id: id,
  reason: 'saves',
  related_save: { title: '我的收藏', url: 'https://saved.com/1' },
  scores: [
    { topic_id: 'a', score: 0.612 },
    { topic_id: 'b', score: 0.401 }
  ]
})

type Send = Parameters<typeof runTrial>[1]['send']
const sender = (match: (body: { user_id: number }) => unknown = () => matched('a')) =>
  vi.fn(async (action: 'build' | 'match', body: unknown) => (action === 'build' ? build() : match(body as { user_id: number })))
const run = (date: string, send: ReturnType<typeof sender>, users = [7, 8]) => runTrial({ users, out, date }, { send: send as Send, log: line => logs.push(line) })
const matchBodies = (send: ReturnType<typeof sender>) =>
  send.mock.calls.filter(([action]) => action === 'match').map(([, body]) => body as { user_id: number; delivered: string[] })
const report = (date: string) => fs.readFileSync(path.join(out, `${date}.md`), 'utf8')

beforeEach(() => {
  out = fs.mkdtempSync(path.join(os.tmpdir(), 'morning-topic-'))
  logs = []
})

afterEach(() => {
  fs.rmSync(out, { recursive: true, force: true })
  vi.unstubAllGlobals()
})

describe('morning topic trial options', () => {
  test('reads the accounts, directory and date', () => {
    expect(parseTrialOptions(['--users', '7,8', '--out', out, '--date', '2026-12-27'])).toEqual({ users: [7, 8], out, date: '2026-12-27' })
  })

  test('uses the current day in Shanghai', () => {
    expect(parseTrialOptions(['--users', '7', '--out', out], new Date('2026-12-27T17:00:00Z')).date).toBe('2026-12-28')
  })

  test.each([
    ['a relative directory', ['--users', '7', '--out', 'reports']],
    ['a directory in the repository', ['--users', '7', '--out', path.join(API_ROOT, 'reports')]],
    ['no directory', ['--users', '7']],
    ['no accounts', ['--out', '/tmp/x']],
    ['an invalid account', ['--users', '7,x', '--out', '/tmp/x']],
    ['an invalid date', ['--users', '7', '--out', '/tmp/x', '--date', '2026-02-31']],
    ['an unknown option', ['--users', '7', '--out', '/tmp/x', '--all', '1']]
  ])('rejects %s', (_name, args) => {
    expect(() => parseTrialOptions(args)).toThrow()
  })

  test('rejects a link that leads into the repository', () => {
    const link = path.join(out, 'link')
    fs.symlinkSync(API_ROOT, link)
    expect(() => parseTrialOptions(['--users', '7', '--out', path.join(link, 'reports')])).toThrow('out_inside_repository')
  })
})

describe('morning topic trial run', () => {
  test('writes the result and a report to rate', async () => {
    await run('2026-12-27', sender())
    expect(fs.readdirSync(out).sort()).toEqual(['2026-12-27.json', '2026-12-27.md'])
    expect(JSON.parse(fs.readFileSync(path.join(out, '2026-12-27.json'), 'utf8')).build.topics).toHaveLength(2)
    const page = report('2026-12-27')
    for (const part of ['标题a中文', '摘要a中文', '原文a-1', 'site1.com', 'https://site1.com/a', '描述a-1中文', '描述a-1 English', '我的收藏', '0.61', '30'])
      expect(page).toContain(part)
    expect(page.match(/评价：好 \/ 一般 \/ 差/g)).toHaveLength(2)
  })

  test('keeps the reports private to the operator', async () => {
    out = path.join(out, 'reports')
    await run('2026-12-27', sender())
    const mode = (file: string) => fs.statSync(file).mode & 0o777
    expect([mode(out), mode(path.join(out, '2026-12-27.md')), mode(path.join(out, '2026-12-27.json'))]).toEqual([0o700, 0o600, 0o600])
  })

  test('sends each account only its own articles from earlier dates', async () => {
    await run(
      '2026-12-26',
      sender(({ user_id }) => matched(user_id === 7 ? 'a' : 'b'))
    )
    await run(
      '2026-12-28',
      sender(() => matched('b'))
    )
    const send = sender()
    await run('2026-12-27', send)
    expect(matchBodies(send).map(body => [body.user_id, body.delivered])).toEqual([
      [7, ['https://site1.com/a', 'https://site2.com/a']],
      [8, ['https://site1.com/b', 'https://site2.com/b']]
    ])
  })

  test('keeps a finished date', async () => {
    await run('2026-12-27', sender())
    fs.appendFileSync(path.join(out, '2026-12-27.md'), '评价已填')
    const before = report('2026-12-27')
    const send = sender()
    await run('2026-12-27', send)
    expect(send).not.toHaveBeenCalled()
    expect(report('2026-12-27')).toBe(before)
  })

  test('reports a failed account and keeps the others', async () => {
    await run(
      '2026-12-27',
      sender(({ user_id }) => {
        if (user_id === 7) throw new Error('request_failed_503')
        return matched('b')
      })
    )
    const page = report('2026-12-27')
    expect(page).toContain('request_failed_503')
    expect(page).toContain('我的收藏')
  })

  test('leaves the date open when every topic fails', async () => {
    const outage = { ...build(), topics: [], counts: { candidates: 30, without_vector: 0, groups: 5, declined: 0, failed: 5 } }
    const send = vi.fn(async () => outage)
    await expect(run('2026-12-27', send as never)).rejects.toThrow('all_topics_failed')
    expect(send).toHaveBeenCalledOnce()
    expect(fs.readdirSync(out)).toEqual([])
  })

  test('writes nothing when the topics cannot be built', async () => {
    const send = vi.fn(async () => {
      throw new Error('request_failed_500')
    })
    await expect(run('2026-12-27', send as never)).rejects.toThrow('request_failed_500')
    expect(fs.readdirSync(out)).toEqual([])
  })
})

describe('morning topic trial requests', () => {
  test('sends the secret in the header and never writes or logs it', async () => {
    const fetched = vi.fn(async (url: URL, init: RequestInit) => {
      if (url.pathname.endsWith('/match')) throw new Error(`refused ${SECRET}`)
      return Response.json({ code: 200, data: build() }, init.method === 'POST' ? {} : { status: 405 })
    })
    vi.stubGlobal('fetch', fetched)
    await runTrial({ users: [7], out, date: '2026-12-27' }, { send: requestSender(new URL('https://api.example.test'), SECRET), log: line => logs.push(line) })
    expect(fetched.mock.calls[0][0].href).toBe('https://api.example.test/v1/recommendations/morning-topics/build')
    expect(fetched.mock.calls[0][1]).toMatchObject({ redirect: 'error', headers: { 'X-Vector-Refresh-Secret': SECRET } })
    const written = fs.readdirSync(out).map(name => fs.readFileSync(path.join(out, name), 'utf8'))
    expect([...written, ...logs].join('\n')).not.toContain(SECRET)
    expect(report('2026-12-27')).toContain('request_failed')
  })

  test.each([
    ['an HTTP error', () => new Response('no', { status: 503 })],
    ['an error code', () => Response.json({ code: 1000, message: 'param' })]
  ])('fails on %s', async (_name, response) => {
    vi.stubGlobal('fetch', async () => response())
    await expect(requestSender(new URL('https://api.example.test'), SECRET)('build', {})).rejects.toThrow('request_failed')
  })
})
