import { parseHTML } from 'linkedom'
import { describe, expect, it, vi } from 'vitest'
import { parseSnapshotTranslation, snapshotTranslationSource, type BookmarkTranslationEvent } from '@slax-reader/contracts/bookmark-translation'
import { BookmarkTranslationOrchestrator } from '@/domain/orchestrator/bookmarkTranslation'
import { BookmarkAiController } from '@/handler/http/bookmarkAiController'
import type { ArticleModelReply } from '@/infra/external/deepseekClient'

const uuid = '12121212-1212-1212-1212-121212121212'
const input = { bookmark_uid: uuid, body_version: 'version-1' }
const nested = '<p>Read ⟦A3⟧ and <a href="https://example.com/private-path"><strong>learn <code>Promise</code></strong></a>.</p>'
const padding = 'Paragraph text with sample terminology. '.repeat(33)
const body = [nested, ...Array.from({ length: 3 }, (_, i) => `<p>Batch ${i + 2}. ${padding}</p>`)].join('')

function fixture({ failAlways = false, stale = false, owner = 1, pro = true, html = body, target = 'https://example.com/post', language = 'zh-CN' } = {}) {
  const counts = new Map<string, number>()
  const order: string[] = []
  const stream: BookmarkTranslationEvent[] = []
  const lookup = vi.fn(async (_uuid: string, user: number) =>
    user === owner
      ? {
          id: 16,
          type: 0,
          deleted_at: null,
          bookmark: { status: 'success', private_user: 0, moderation_result: 0, content_key: 'html/body/source.html', target_url: target }
        }
      : null
  )
  const model = {
    chat: vi.fn(async (parts: { parts: { text: string }[] }[]): Promise<ArticleModelReply> => {
      const data = JSON.parse(parts[0].parts[0].text)
      const id: string = data.units.at(-1).id
      order.push(id)
      counts.set(id, (counts.get(id) ?? 0) + 1)
      expect(JSON.stringify(data)).not.toContain('private-path')
      expect(JSON.stringify(data)).not.toContain('<p>')
      const invalid = id === 'p3' && (failAlways || counts.get(id) === 1)
      return {
        text: JSON.stringify({
          units: invalid
            ? [{ id: 'wrong', text: 'Invalid output' }]
            : data.units.map((unit: { id: string; text: string }) => ({
                id: unit.id,
                text: unit.text
              }))
        }),
        usage: { inputTokens: 100, outputTokens: 50 },
        finishReason: 'STOP'
      }
    })
  }
  let cached: unknown
  const repo = {
    find: vi.fn(async () => cached),
    save: vi.fn(async (_key: unknown, _model: unknown, payload: unknown) => {
      cached = payload
      return true
    })
  }
  const lock = { setIfAbsent: vi.fn(async () => true), deleteIfUnchanged: vi.fn(async () => true) }
  const service = new BookmarkTranslationOrchestrator(
    { getUserBookmarkByUId: lookup } as never,
    repo as never,
    (() => ({
      headBookmarkBody: async () => ({ size: html.length, etag: 'fixture-etag', version: stale ? 'version-2' : 'version-1' }),
      getBookmarkBody: async () => ({ version: 'version-1', text: async () => html, body: new ReadableStream() })
    })) as never,
    (() => ({ bookmarkTranslationLock: () => lock })) as never,
    model as never,
    {
      getUserInfo: async () => ({
        subscription: {
          subscription_type: pro ? 2 : 0,
          subscription_end_at: new Date(Date.now() + 10_000)
        },
        ai_lang: language
      })
    } as never
  )
  const ctx = { getUserId: () => 1, execution: { waitUntil: () => {} } } as never
  const run = () =>
    service.translate(
      ctx,
      input,
      async event => {
        stream.push(event)
      },
      new AbortController().signal
    )
  return { run, stream, order, repo, model, service, ctx }
}

describe('BookmarkTranslationOrchestrator', () => {
  it('validates rich text with literal markers and checks formatting parentage', () => {
    const source = snapshotTranslationSource(parseHTML(nested).document.querySelector('p')!)!
    expect(source.source).toBe('Read ⟦L1⟧ and ⟦A2⟧⟦B3⟧learn ⟦C4⟧⟦/B3⟧⟦/A2⟧.')
    expect(parseSnapshotTranslation(source, '参阅⟦A2⟧⟦B3⟧讲解 ⟦C4⟧⟦/B3⟧⟦/A2⟧和 ⟦L1⟧。')).not.toBeNull()
    expect(parseSnapshotTranslation(source, '参阅⟦A2⟧⟦B3⟧讲解⟦/B3⟧⟦/A2⟧ ⟦C4⟧ 和 ⟦L1⟧。')).toBeNull()
    expect(parseSnapshotTranslation(source, source.source + '⟦C4⟧')).toBeNull()
  })

  it('finishes the initial pass before repairing only the failed batch and reuses the complete cache', async () => {
    const f = fixture()
    await f.run()
    expect(f.order).toEqual(['p2', 'p3', 'p4', 'p3'])
    expect(f.stream.map(event => (event.type === 'batch' ? event.units.at(-1)?.id : event.status))).toEqual(['p2', 'p4', 'p3', 'complete'])
    expect(f.repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ target_language: 'zh-CN', user_bookmark_id: 16 }),
      'deepseek-flash',
      expect.arrayContaining([expect.objectContaining({ id: 'p3' })])
    )
    await f.run()
    expect(f.order).toHaveLength(4)
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'complete' })
  })

  it('stops after two repair attempts and keeps usable batches outside the complete cache', async () => {
    const f = fixture({ failAlways: true })
    await f.run()
    expect(f.order).toEqual(['p2', 'p3', 'p4', 'p3', 'p3'])
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'partial' })
    expect(f.repo.save).not.toHaveBeenCalled()
  })

  it.each([
    [{ stale: true }, 'stale'],
    [{ owner: 2 }, 'unavailable'],
    [{ pro: false }, 'unavailable'],
    [{ html: '<slax-media data-kind="audio"></slax-media><p>Podcast paragraph</p>' }, 'unavailable'],
    [{ target: 'https://youtu.be/Abcdefghijk' }, 'unavailable']
  ] as const)('does not send ineligible bodies to the provider for %o', async (options, status) => {
    const f = fixture(options)
    await f.run()
    expect(f.model.chat).not.toHaveBeenCalled()
    expect(f.stream).toEqual([{ type: 'done', status }])
  })

  it('keeps a saved regional AI language in the generation and cache identity', async () => {
    const f = fixture({ language: 'zh_TW' })
    await f.run()
    expect(f.repo.save).toHaveBeenCalledWith(expect.objectContaining({ target_language: 'zh-TW' }), 'deepseek-flash', expect.any(Array))
    expect(f.stream[0]).toMatchObject({ type: 'batch', language: 'zh-TW' })
  })

  it('returns a private NDJSON stream through the bookmark controller', async () => {
    const f = fixture()
    const controller = Object.assign(Object.create(BookmarkAiController.prototype), { bookmarkTranslation: f.service }) as BookmarkAiController
    const response = await controller.handleUserBookmarkTranslationRequest(
      f.ctx,
      new Request('https://example.com/v1/bookmark/translation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      })
    )
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    const events = (await response.text())
      .trim()
      .split('\n')
      .map(line => JSON.parse(line) as BookmarkTranslationEvent)
    expect(events[0]).toMatchObject({ type: 'batch', language: 'zh-CN' })
    expect(events.at(-1)).toEqual({ type: 'done', status: 'complete' })
  })
})
