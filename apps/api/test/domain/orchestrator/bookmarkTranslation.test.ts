import { parseHTML } from 'linkedom'
import { describe, expect, it, vi } from 'vitest'
import {
  parseBookmarkTranslationRequest, parseSnapshotTranslation, snapshotTranslationMarkers, snapshotTranslationSource,
  type BookmarkTranslationEvent, type BookmarkTranslationRequest
} from '@slax-reader/contracts/bookmark-translation'
import { BookmarkTranslationOrchestrator } from '@/domain/orchestrator/bookmarkTranslation'
import { BookmarkAiController } from '@/handler/http/bookmarkAiController'
import { DeepSeekError, type ArticleModel, type ArticleModelReply } from '@/infra/external/deepseekClient'
import { ContextManager } from '@/utils/context'

const uuid = '12121212-1212-1212-1212-121212121212'
const nested = '<p>Read ⟦A3⟧ and <a href="https://example.com/private-path"><strong>learn <code>Promise</code></strong></a>.</p>'
const source = snapshotTranslationSource(parseHTML(nested).document.querySelector('p')!)!
const rich = { id: 'p1', source: source.source, occurrence: 0, markers: snapshotTranslationMarkers(source) }
const plain = { id: 'p2', source: 'Later paragraph.', occurrence: 0, markers: [] }
const richText = '参阅⟦A2⟧⟦B3⟧讲解 ⟦C4⟧⟦/B3⟧⟦/A2⟧和 ⟦L1⟧。'
const input: BookmarkTranslationRequest = { bookmark_uid: uuid, body_version: 'version-1', target_language: 'zh-Hans', units: [rich, plain] }

function fixture({ pro = true, expired = false, owner = true, media = false } = {}) {
  const lookup = vi.fn(async () => owner ? {
    id: 16, type: 0, deleted_at: null,
    bookmark: { id: 11, status: 'success', private_user: 0, moderation_result: 0, content_key: 'html/body/source.html', target_url: 'https://example.com/post' }
  } : null)
  const results = new Map<string, string>()
  const repo = {
    findParagraphs: vi.fn(async (_key: unknown, keys: string[]) => new Map(keys.flatMap(key => results.has(key) ? [[key, results.get(key)!] as const] : []))),
    mergeParagraphs: vi.fn(async (_key: unknown, _model: string, units: Map<string, string>) => {
      units.forEach((text, key) => results.set(key, text))
      return { canonical: units, written: units.size, skippedAtLimit: 0 }
    })
  }
  const head = vi.fn(async () => ({ size: 100, version: 'version-1' }))
  const lock = { setIfAbsent: vi.fn(async () => true), deleteIfUnchanged: vi.fn(async () => true) }
  const model = { chat: vi.fn(async (...[messages]: Parameters<ArticleModel['chat']>): Promise<ArticleModelReply> => {
    const payload = JSON.parse(messages[0]!.parts[0]!.text)
    expect(JSON.stringify(payload)).not.toContain('private-path')
    return { finishReason: 'STOP', text: JSON.stringify({ units: payload.units.map((unit: { id: string }) => ({
      id: unit.id, text: unit.id === 'p1' ? richText : '后面的段落。'
    })) }) }
  }) }
  const service = new BookmarkTranslationOrchestrator(
    { getUserBookmarkByUId: lookup } as never, repo as never, (() => ({ headBookmarkBody: head })) as never,
    (() => ({ bookmarkTranslationLock: () => lock })) as never, model as never,
    { getUserSubscriptionInfo: async () => ({ subscription_type: pro ? 2 : 0, subscription_end_at: new Date(Date.now() + (expired ? -10_000 : 10_000)) }) } as never,
    { mediaRef: async () => media } as never
  )
  const background: Promise<unknown>[] = []
  const ctx = new ContextManager({ waitUntil: work => background.push(work) } as ExecutionContext, {} as Env)
  ctx.setUserInfo(1, 1, '', 'en')
  const run = async (request = input) => {
    const events: BookmarkTranslationEvent[] = []
    await service.translate(ctx, request, async event => { events.push(event) }, new AbortController().signal)
    return events
  }
  return { run, repo, model, service, ctx, background, lock, head }
}

describe('viewport bookmark translation', () => {
  it('validates rich-text topology and the bounded request', () => {
    expect(parseSnapshotTranslation(source, richText)).not.toBeNull()
    expect(parseBookmarkTranslationRequest(input)).toEqual(input)
    expect(parseBookmarkTranslationRequest({ ...input, source_language: 'ja' })).toEqual({ ...input, source_language: 'ja' })
    expect(parseBookmarkTranslationRequest({ ...input, source_language: 'fr' })).toBeNull()
    expect(parseBookmarkTranslationRequest({ ...input, target_language: 'fr' })).toBeNull()
    expect(parseBookmarkTranslationRequest({ ...input, units: [rich, { ...plain, id: rich.id }] })).toBeNull()
    expect(parseBookmarkTranslationRequest({ ...input, units: [{ ...rich, markers: rich.markers.slice(1) }] })).toBeNull()
  })

  it('uses the requested language and reads only R2 metadata, then serves matching cached paragraphs', async () => {
    const f = fixture()
    expect((await f.run()).at(-1)).toEqual({ type: 'done', status: 'complete' })
    const reused = await f.run({ ...input, units: [{ ...rich, id: 'p6' }] })
    expect(reused[0]).toEqual({ type: 'start', language: 'zh-Hans' })
    expect(reused[1]).toMatchObject({ type: 'batch', units: [{ id: 'p6', text: richText, origin: 'cache' }] })
    expect(f.model.chat).toHaveBeenCalledTimes(1)
  })

  it('uses scoped Chinese prompts and keeps separate fingerprints for the unchanged general prompt', async () => {
    const f = fixture()
    await f.run()
    const general = f.model.chat.mock.calls[0]![2].systemInstruction
    const englishSource = { ...input, source_language: 'en' } as const
    const japaneseSource = { ...input, source_language: 'ja' } as const
    expect((await f.run(englishSource))[1]).toMatchObject({ type: 'batch', units: [{ origin: 'generated' }, { origin: 'generated' }] })
    const english = f.model.chat.mock.calls[1]![2].systemInstruction
    expect(english.startsWith(general)).toBe(true)
    expect(english).toContain('put the embedded event in a short opening clause')
    expect(english).toContain('Preserve the exact scope of any')
    expect(english).toContain('many, few, several, barely, almost')

    await f.run(japaneseSource)
    const japanese = f.model.chat.mock.calls[2]![2].systemInstruction
    expect(japanese).toContain('First decide the function silently')
    expect(japanese).toContain('hesitating, or expressing surprise')
    expect(japanese).toContain('Copy every ⟦…⟧ marker')
    expect(japanese).not.toContain('put the embedded event')

    for (const request of [input, englishSource, japaneseSource]) {
      expect((await f.run(request))[1]).toMatchObject({ type: 'batch', units: [{ origin: 'cache' }, { origin: 'cache' }] })
    }
    expect(f.model.chat).toHaveBeenCalledTimes(3)
    const cacheKeys = f.repo.mergeParagraphs.mock.calls.map(([, , units]) => [...units.keys()])
    expect(new Set(cacheKeys.flat()).size).toBe(6)
    expect(new Set(f.repo.mergeParagraphs.mock.calls.map(([key]) => JSON.stringify(key))).size).toBe(1)
  })

  it('keeps both the general prompt and cache path for English output', async () => {
    const f = fixture()
    const request = { ...input, target_language: 'en' } as const
    await f.run(request)
    const instruction = f.model.chat.mock.calls[0]![2].systemInstruction
    expect(instruction).toContain('Translate the given units into English with publication-quality prose.')
    expect(instruction).not.toContain('First decide the function silently')
    const cached = await f.run({ ...request, source_language: 'ja' })
    expect(cached[1]).toMatchObject({ type: 'batch', units: [{ origin: 'cache' }, { origin: 'cache' }] })
    expect(f.model.chat).toHaveBeenCalledOnce()
  })

  it('generates each missing fingerprint once and returns the result for every source occurrence', async () => {
    const f = fixture()
    const duplicate = { ...plain, id: 'p3', occurrence: 1 }
    const withContext = { ...plain, id: 'p4', occurrence: 2, before: 'Different context.' }
    const request = { ...input, units: [plain, duplicate, withContext] }
    f.model.chat.mockResolvedValueOnce({
      finishReason: 'STOP',
      text: JSON.stringify({ units: [{ id: 'p2', text: '相同的译文。' }, { id: 'p4', text: '不同上下文的译文。' }] })
    })
    const events = await f.run(request)
    expect(f.model.chat).toHaveBeenCalledOnce()
    const prompt = JSON.parse(f.model.chat.mock.calls[0]![0][0]!.parts[0]!.text)
    expect(prompt.units.map((unit: { id: string }) => unit.id)).toEqual(['p2', 'p4'])
    expect(events[1]).toEqual({
      type: 'batch', language: 'zh-Hans', units: [
        { id: 'p2', source: plain.source, occurrence: 0, text: '相同的译文。', origin: 'generated' },
        { id: 'p3', source: plain.source, occurrence: 1, text: '相同的译文。', origin: 'generated' },
        { id: 'p4', source: plain.source, occurrence: 2, text: '不同上下文的译文。', origin: 'generated' }
      ]
    })
    expect(events.at(-1)).toEqual({ type: 'done', status: 'complete' })
    expect(f.repo.mergeParagraphs.mock.calls[0]![2].size).toBe(2)
    expect((await f.run(request))[1]).toMatchObject({ type: 'batch', units: [
      { id: 'p2', origin: 'cache' }, { id: 'p3', origin: 'cache' }, { id: 'p4', origin: 'cache' }
    ] })
    expect(f.model.chat).toHaveBeenCalledOnce()
  })

  it('retries a failed fingerprint once per attempt and reports every affected ID', async () => {
    const f = fixture()
    const duplicate = { ...plain, id: 'p3', occurrence: 1 }
    f.model.chat.mockResolvedValueOnce({ finishReason: 'STOP', text: JSON.stringify({ units: [{ id: 'p1', text: richText }] }) })
      .mockResolvedValue({ finishReason: 'STOP', text: '{"units":[]}' })

    expect((await f.run({ ...input, units: [rich, plain, duplicate] })).at(-1)).toEqual({
      type: 'done', status: 'partial', failed_ids: ['p2', 'p3']
    })
    expect(f.model.chat.mock.calls.map(([parts]) => JSON.parse(parts[0]!.parts[0]!.text).units.map((unit: { id: string }) => unit.id))).toEqual([
      ['p1', 'p2'], ['p2'], ['p2']
    ])
    expect([...f.repo.mergeParagraphs.mock.calls[0]![2].values()]).toEqual([richText])
  })

  it('retries only the invalid paragraph and checkpoints successful units', async () => {
    const f = fixture()
    const invalid = { finishReason: 'STOP', text: JSON.stringify({ units: [{ id: 'p1', text: richText }] }) } as const
    f.model.chat.mockResolvedValueOnce(invalid)
      .mockResolvedValueOnce({ finishReason: 'STOP', text: '{"units":[]}' })
      .mockResolvedValueOnce({ finishReason: 'STOP', text: '{"units":[]}' })
    const events = await f.run()
    expect(events.at(-1)).toEqual({ type: 'done', status: 'partial', failed_ids: ['p2'] })
    expect(f.model.chat.mock.calls.slice(1).map(([parts]) => JSON.parse(parts[0]!.parts[0]!.text).units.map((unit: { id: string }) => unit.id))).toEqual([['p2'], ['p2']])
    expect([...f.repo.mergeParagraphs.mock.calls[0]![2].values()]).toEqual([richText])
    expect((await f.run()).at(-1)).toEqual({ type: 'done', status: 'complete' })
    expect(JSON.parse(f.model.chat.mock.calls[3]![0][0]!.parts[0]!.text).units.map((unit: { id: string }) => unit.id)).toEqual(['p2'])
  })

  it.each(['capacity', 'write_error'] as const)('logs cache %s and still returns both generated paragraphs', async kind => {
    const f = fixture()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      if (kind === 'capacity') {
        f.repo.mergeParagraphs.mockImplementationOnce(async (_key, _model, units) => ({ canonical: units, written: 1, skippedAtLimit: 1 }))
      } else {
        f.repo.mergeParagraphs.mockRejectedValueOnce(new Error('Sensitive database detail'))
      }
      const events = await f.run()
      expect(events[1]).toMatchObject({ type: 'batch', units: [{ id: 'p1', text: richText }, { id: 'p2', text: '后面的段落。' }] })
      expect(events.at(-1)).toEqual({ type: 'done', status: 'complete' })
      expect(warn).toHaveBeenCalledTimes(1)
      const log = JSON.parse(String(warn.mock.calls[0]![0]))
      expect(log).toEqual({
        run_id: expect.any(String),
        attempted_units: 2,
        ...(kind === 'capacity'
          ? { event: 'bookmark_translation_cache_limit_reached', written_units: 1, skipped_units: 1 }
          : { event: 'bookmark_translation_progress_save_failed' })
      })
    } finally {
      warn.mockRestore()
    }
  })

  it('rejects stale snapshots before generation and after a body change during generation', async () => {
    const f = fixture()
    expect((await f.run({ ...input, body_version: 'other' })).at(-1)).toEqual({ type: 'done', status: 'stale' })
    expect(f.model.chat).not.toHaveBeenCalled()
    f.head.mockResolvedValueOnce({ size: 100, version: 'version-1' }).mockResolvedValueOnce({ size: 100, version: 'version-2' })
    expect((await f.run()).at(-1)).toEqual({ type: 'done', status: 'stale' })
    expect(f.repo.mergeParagraphs).not.toHaveBeenCalled()
  })

  it.each([{ pro: false }, { expired: true }, { owner: false }, { media: true }])('rejects ineligible requests %o', async options => {
    const f = fixture(options)
    expect((await f.run()).at(-1)).toEqual({ type: 'done', status: 'unavailable' })
    expect(f.model.chat).not.toHaveBeenCalled()
    expect(f.head).not.toHaveBeenCalled()
  })

  it('limits the streamed body even without Content-Length', async () => {
    const f = fixture()
    const controller = Object.assign(Object.create(BookmarkAiController.prototype), { bookmarkTranslation: f.service }) as BookmarkAiController
    const canceled = vi.fn()
    const bytes = new TextEncoder().encode(JSON.stringify(input))
    let chunk = 0
    const body = new ReadableStream<Uint8Array>({
      pull(stream) {
        stream.enqueue(chunk++ === 0 ? bytes : new Uint8Array(128 * 1024))
      },
      cancel: canceled
    })
    const request = new Request('https://example.com/v1/bookmark/translation', { method: 'POST', body, duplex: 'half' } as RequestInit)
    expect(request.headers.has('Content-Length')).toBe(false)
    const response = await controller.handleUserBookmarkTranslationRequest(f.ctx, request)
    expect((await response.json() as { code: number }).code).not.toBe(200)
    expect(canceled).toHaveBeenCalledOnce()
    expect(f.head).not.toHaveBeenCalled()
    expect(f.model.chat).not.toHaveBeenCalled()
  })

  it('does not retry a provider balance rejection and still serves cached units', async () => {
    const f = fixture()
    await f.run({ ...input, units: [rich] })
    f.model.chat.mockRejectedValue(new DeepSeekError('http', 402))
    const events = await f.run()
    expect(events).toContainEqual(expect.objectContaining({ type: 'batch', units: [expect.objectContaining({ id: 'p1', origin: 'cache' })] }))
    expect(events.at(-1)).toEqual({ type: 'done', status: 'partial', failed_ids: ['p2'] })
    expect(f.model.chat).toHaveBeenCalledTimes(2)
  })

  it('retains NDJSON and defers cleanup until cached and model data are streamed', async () => {
    const f = fixture()
    const controller = Object.assign(Object.create(BookmarkAiController.prototype), { bookmarkTranslation: f.service }) as BookmarkAiController
    const response = await controller.handleUserBookmarkTranslationRequest(f.ctx, new Request('https://example.com/v1/bookmark/translation', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input)
    }))
    expect(response.headers.get('content-type')).toContain('application/x-ndjson')
    await f.ctx.cleanup()
    const events = (await response.text()).trim().split('\n').map(line => JSON.parse(line))
    expect(events.map(event => event.type)).toEqual(['start', 'batch', 'done'])
    await Promise.all(f.background)
  })
})
