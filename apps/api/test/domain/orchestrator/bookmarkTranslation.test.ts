import { parseHTML } from 'linkedom'
import { describe, expect, it, vi } from 'vitest'
import { parseSnapshotTranslation, snapshotTranslationSource, type BookmarkTranslationEvent } from '@slax-reader/contracts/bookmark-translation'
import { BookmarkTranslationOrchestrator } from '@/domain/orchestrator/bookmarkTranslation'
import { BookmarkAiController } from '@/handler/http/bookmarkAiController'
import { DeepSeekError, type ArticleModelReply } from '@/infra/external/deepseekClient'
import type { BookmarkTranslationProgressUnit } from '@/infra/repository/dbBookmarkTranslation'
import { ContextManager } from '@/utils/context'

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
      if (id === 'p3' && failAlways) throw new DeepSeekError('transport')
      const invalid = id === 'p3' && counts.get(id) === 1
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
  let progress: BookmarkTranslationProgressUnit[] = []
  const repo = {
    find: vi.fn(async () => cached),
    findProgress: vi.fn(async () => progress),
    saveProgress: vi.fn(async (_key: unknown, _model: unknown, units: BookmarkTranslationProgressUnit[]) => {
      progress = units
      return true
    }),
    save: vi.fn(async (_key: unknown, _model: unknown, payload: unknown) => {
      cached = payload
      progress = []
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
  const background: Promise<unknown>[] = []
  const ctx = new ContextManager({ waitUntil: work => background.push(work) } as ExecutionContext, {} as Env)
  ctx.setUserInfo(1, 1, '', 'en')
  const run = () =>
    service.translate(
      ctx,
      input,
      async event => {
        stream.push(event)
      },
      new AbortController().signal
    )
  return { run, stream, order, repo, model, service, ctx, background, lock, allowModelRepair: () => { failAlways = false } }
}

function requestTranslation(service: BookmarkTranslationOrchestrator, ctx: ContextManager, signal?: AbortSignal) {
  const controller = Object.assign(Object.create(BookmarkAiController.prototype), { bookmarkTranslation: service }) as BookmarkAiController
  return controller.handleUserBookmarkTranslationRequest(ctx, new Request('https://example.com/v1/bookmark/translation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal
  }))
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
    expect(f.stream.map(event => event.type === 'batch' ? event.units.at(-1)?.id : event.type === 'start' ? event.language : event.status))
      .toEqual(['zh-CN', 'p2', 'p4', 'p3', 'complete'])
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
    expect(f.repo.saveProgress).toHaveBeenCalledOnce()
  })

  it('streams saved units and sends only the batch that timed out on the previous request', async () => {
    const f = fixture({ failAlways: true })
    await f.run()
    f.order.length = 0
    f.stream.length = 0

    await f.run()
    expect(f.order).toEqual(['p3', 'p3', 'p3'])
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'partial' })
    expect(f.repo.saveProgress).toHaveBeenCalledOnce()

    f.allowModelRepair()
    f.order.length = 0
    f.stream.length = 0
    await f.run()
    expect(f.order).toEqual(['p3'])
    expect(f.stream[1]).toMatchObject({ type: 'batch', units: [{ id: 'p1' }, { id: 'p2' }, { id: 'p4' }] })
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'complete' })
    await f.run()
    expect(f.order).toEqual(['p3'])
  })

  it('fills a newly eligible repeated paragraph and restores the old unit at its original element', async () => {
    const html = '<article><p>Same words.</p><p>Same words.</p></article>'
    const f = fixture({ html })
    f.repo.findProgress.mockResolvedValueOnce([{ anchor: 2, source: 'Same words.', text: 'Saved translation of the second paragraph.' }])
    await f.run()

    expect(f.order).toEqual(['p1'])
    expect(f.stream[1]).toMatchObject({ type: 'batch', units: [{ id: 'p2', occurrence: 1, text: 'Saved translation of the second paragraph.' }] })
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'complete' })
  })

  it('only offers retry until the model failures are resolved on a snapshot with uncovered prose', async () => {
    const f = fixture({ failAlways: true, html: `${body}<div>Uncovered prose.</div>` })
    await f.run()
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'partial' })

    f.allowModelRepair()
    f.order.length = 0
    await f.run()
    expect(f.order).toEqual(['p3'])
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'partial', reason: 'unsupported_prose', retryable: false })
    await f.run()
    expect(f.order).toEqual(['p3'])
    expect(f.repo.save).not.toHaveBeenCalled()
  })

  it('checkpoints validated work when the model budget stops other calls', async () => {
    const f = fixture()
    const budget = new AbortController()
    const realTimeout = AbortSignal.timeout.bind(AbortSignal)
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => ms === 98_000 ? budget.signal : realTimeout(ms))
    const attempt = f.model.chat.getMockImplementation()!
    f.model.chat.mockImplementationOnce(async parts => {
      const result = await attempt(parts)
      budget.abort(new DOMException('Model budget', 'TimeoutError'))
      return result
    })
    const abortAttempt = () => new Promise<never>((_, reject) => {
      budget.signal.addEventListener('abort', () => reject(budget.signal.reason), { once: true })
    })
    f.model.chat.mockImplementationOnce(abortAttempt).mockImplementationOnce(abortAttempt)
    try {
      await f.run()
      expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'partial' })
      expect(f.repo.saveProgress.mock.calls[0]?.[2]).toMatchObject([{ anchor: 0 }, { anchor: 4 }])
      expect(f.repo.save).not.toHaveBeenCalled()
    } finally {
      timeout.mockRestore()
    }
  })

  it('saves progress before the HTTP deadline even when the stream reader stops consuming batches', async () => {
    const f = fixture({ failAlways: true })
    const budget = new AbortController()
    const realTimeout = AbortSignal.timeout.bind(AbortSignal)
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => ms === 98_000 ? budget.signal : realTimeout(ms))
    try {
      const response = await requestTranslation(f.service, f.ctx)
      await f.ctx.cleanup()
      const reader = response.body!.getReader()
      try {
        await reader.read()
        await vi.waitFor(() => expect(f.order).toContain('p4'))
        budget.abort()
        await vi.waitFor(() => expect(f.repo.saveProgress).toHaveBeenCalledOnce())
        expect(f.repo.saveProgress.mock.calls[0]?.[2]).toHaveLength(3)
      } finally {
        await reader.cancel()
        await Promise.all(f.background)
      }
    } finally {
      timeout.mockRestore()
    }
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

  const english = 'Readers can find the saved article and open it again at any time.'
  const englishWithSpanish = 'If a person knocks over some crates in your shop and you want to reassure them that it is not a problem, you would say no pasa nada.'

  it('returns original when every extracted paragraph already matches the target language', async () => {
    const f = fixture({ html: '<p>' + english + '</p>', language: 'en' })
    await f.run()
    expect(f.stream).toEqual([{ type: 'start', language: 'en' }, { type: 'done', status: 'complete', reason: 'same_language' }])
    expect(f.model.chat).not.toHaveBeenCalled()
    expect(f.repo.save).not.toHaveBeenCalled()

    const uncovered = fixture({ html: '<p>' + english + '</p><div>Uncovered prose.</div>', language: 'en' })
    await uncovered.run()
    expect(uncovered.stream).toEqual([{ type: 'done', status: 'unavailable', reason: 'unsupported_prose' }])
    expect(uncovered.model.chat).not.toHaveBeenCalled()
  })

  it('sends only the mixed paragraph, keeps its original ID, and reuses the complete cache', async () => {
    const f = fixture({ html: '<p>' + english + '</p><p>' + englishWithSpanish + '</p><p>' + english + '</p>', language: 'en' })
    await f.run()
    expect(f.order).toEqual(['p2'])
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'complete' })
    expect(f.repo.save).toHaveBeenCalledWith(expect.objectContaining({ format_version: 2 }), 'deepseek-flash', [
      { id: 'p2', source: englishWithSpanish, occurrence: 0, text: englishWithSpanish }
    ])
    await f.run()
    expect(f.order).toEqual(['p2'])
  })

  it('keeps source neighbors as context and preserves the occurrence after skipping a repeated paragraph', async () => {
    const f = fixture({ html: '<p>' + english + '</p><p lang="es">' + english + '</p><p>' + english + '</p>', language: 'en' })
    await f.run()
    expect(f.order).toEqual(['p2'])
    expect(JSON.parse(f.model.chat.mock.calls[0]![0][0]!.parts[0]!.text)).toEqual({
      context_before: english,
      context_after: english,
      units: [{ id: 'p2', text: english }]
    })
    expect(f.stream[1]).toMatchObject({ type: 'batch', units: [{ id: 'p2', occurrence: 1 }] })
  })

  it('only resumes missing model work when same-language text and saved units share a snapshot', async () => {
    const foreign = 'Los lectores pueden guardar una copia del artículo para leerlo más tarde. '.repeat(20)
    const paragraphs = ['<p>' + english + '</p>', ...['Dos.', 'Tres.', 'Cuatro.'].map(prefix => '<p>' + prefix + ' ' + foreign + '</p>')]
    const f = fixture({ html: paragraphs.join(''), failAlways: true, language: 'en' })
    await f.run()
    expect(f.order).toEqual(['p2', 'p3', 'p4', 'p3', 'p3'])
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'partial' })
    expect(f.repo.saveProgress).toHaveBeenCalledTimes(1)
    f.allowModelRepair()
    f.order.length = 0
    f.stream.length = 0
    await f.run()
    expect(f.order).toEqual(['p3'])
    expect(f.stream[1]).toMatchObject({ type: 'batch', units: [{ id: 'p2' }, { id: 'p4' }] })
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'complete' })
  })

  it('keeps a saved regional AI language in the generation and cache identity', async () => {
    const f = fixture({ language: 'zh_TW' })
    await f.run()
    expect(f.repo.save).toHaveBeenCalledWith(expect.objectContaining({ target_language: 'zh-TW' }), 'deepseek-flash', expect.any(Array))
    expect(f.stream[0]).toEqual({ type: 'start', language: 'zh-TW' })
    expect(f.model.chat).toHaveBeenCalledWith(expect.any(Array), expect.any(Object), { systemInstruction: expect.stringContaining('Traditional Chinese') })
  })

  it('uses a base language name in the prompt and preserves the full canonical locale for caching', async () => {
    const f = fixture({ language: 'en-u-ca-gregory' })
    await f.run()
    expect(f.stream[0]).toEqual({ type: 'start', language: 'en-u-ca-gregory' })
    expect(f.repo.save).toHaveBeenCalledWith(expect.objectContaining({ target_language: 'en-u-ca-gregory', format_version: 2 }), 'deepseek-flash', expect.any(Array))
  })

  it.each([
    [`<p>${'a'.repeat(2400)}</p>`, true],
    [`<p>${'a'.repeat(2401)}</p>`, false],
    ['<p>Press <kbd>Enter</kbd> to continue.</p>', false],
    ['<p><img src="/asset.png"><code>Promise</code></p><pre><code>console.log()</code></pre>', true]
  ] as const)('classifies whether all prose was translated for %s', async (additional, complete) => {
    const f = fixture({ html: `<p>Short heading.</p>${additional}` })
    await f.run()
    expect(f.stream.at(-1)).toEqual(complete
      ? { type: 'done', status: 'complete' }
      : { type: 'done', status: 'partial', reason: 'unsupported_prose', retryable: false })
    expect(f.repo.save).toHaveBeenCalledTimes(complete ? 1 : 0)
  })

  it.each([
    ['Parent text', false, ['Child text']],
    ['<strong>Parent text</strong>', false, ['Child text']],
    ['', true, ['Child text']],
    ['<span hidden>Hidden text</span><code>Protected code</code>', true, ['Child text']],
    ['<p>Wrapped parent text</p>', true, ['Wrapped parent text', 'Child text']]
  ] as const)('classifies nested list coverage for %s', async (parentText, complete, sources) => {
    const f = fixture({ html: `<ul><li>${parentText}<ul><li>Child text</li></ul></li></ul>` })
    await f.run()
    expect(f.stream.find(event => event.type === 'batch')).toMatchObject({ units: sources.map(source => ({ source })) })
    expect(f.stream.at(-1)).toEqual(complete
      ? { type: 'done', status: 'complete' }
      : { type: 'done', status: 'partial', reason: 'unsupported_prose', retryable: false })
    expect(f.repo.save).toHaveBeenCalledTimes(complete ? 1 : 0)
  })

  it.each([
    ['<article><h2>Title</h2><div>Body text</div></article>', 'Title'],
    ['<main>Lead text<p>Body paragraph</p></main>', 'Body paragraph'],
    ['<h2>Title</h2><blockquote>Quoted body</blockquote>', 'Title']
  ])('returns partial when the snapshot has visible text outside translated units in %s', async (html, source) => {
    const f = fixture({ html })
    await f.run()
    await f.run()
    expect(f.stream.find(event => event.type === 'batch')).toMatchObject({ units: [{ source }] })
    expect(f.stream.filter(event => event.type === 'done')).toEqual([
      { type: 'done', status: 'partial', reason: 'unsupported_prose', retryable: false },
      { type: 'done', status: 'partial', reason: 'unsupported_prose', retryable: false }
    ])
    expect(f.repo.save).not.toHaveBeenCalled()
    expect(f.repo.saveProgress).toHaveBeenCalledOnce()
    expect(f.model.chat).toHaveBeenCalledOnce()
  })

  it('keeps protected content and document metadata out of the coverage check', async () => {
    const f = fixture({ html: '<html><head><title>Document title</title></head><body><main><div hidden>Hidden sibling</div><p>Body text</p><table><tr><td>Protected cell</td></tr></table></main></body></html>' })
    await f.run()
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'complete' })
    expect(f.repo.save).toHaveBeenCalledOnce()
  })

  it.each([
    '<noscript><p>Enable scripts to view this media.</p></noscript>',
    '<audio controls>Audio playback is not supported.</audio>',
    '<video controls>Video playback is not supported.</video>',
    '<video controls><p>Video playback is not supported.</p></video>'
  ])('caches complete prose without translating fallback content in %s', async fallback => {
    const f = fixture({ html: `<article><p>Body text.</p><figure>${fallback}<figcaption>Visible caption.</figcaption></figure></article>` })
    await f.run()
    await f.run()

    expect(f.stream.flatMap(event => (event.type === 'batch' ? [event.units.map(unit => unit.source)] : []))).toEqual([
      ['Body text.', 'Visible caption.'],
      ['Body text.', 'Visible caption.']
    ])
    expect(f.stream.filter(event => event.type === 'done')).toEqual([
      { type: 'done', status: 'complete' },
      { type: 'done', status: 'complete' }
    ])
    expect(f.repo.save).toHaveBeenCalledOnce()
    expect(f.model.chat).toHaveBeenCalledOnce()
  })

  it('keeps visible wrapper text outside complete results when media fallback is present', async () => {
    const f = fixture({ html: '<article><p>Body text.</p><video controls>Video fallback.</video><div>Visible wrapper text.</div></article>' })
    await f.run()

    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'partial', reason: 'unsupported_prose', retryable: false })
    expect(f.repo.save).not.toHaveBeenCalled()
  })

  it('reports a snapshot with uncovered prose and no supported units as unavailable', async () => {
    const f = fixture({ html: '<article><div>Unsupported body text</div></article>' })
    await f.run()
    expect(f.stream).toEqual([{ type: 'done', status: 'unavailable', reason: 'unsupported_prose' }])
    expect(f.model.chat).not.toHaveBeenCalled()
  })

  it('reports the whole article limit without starting a model run', async () => {
    const f = fixture({ html: '<p>' + 'a'.repeat(1800) + '</p>' + `<p>${'b'.repeat(1800)}</p>`.repeat(24) })
    await f.run()
    expect(f.stream).toEqual([{ type: 'done', status: 'unavailable', reason: 'article_limit' }])
    expect(f.model.chat).not.toHaveBeenCalled()
  })

  it('rejects overlapping work and allows later runs for incomplete translations', async () => {
    const f = fixture({ failAlways: true })
    f.lock.setIfAbsent.mockResolvedValueOnce(false)
    await f.run()
    expect(f.stream.at(-1)).toEqual({ type: 'done', status: 'busy' })
    expect(f.model.chat).not.toHaveBeenCalled()
    for (let run = 0; run < 11; run++) await f.run()
    expect(f.stream.filter(event => event.type === 'done' && event.status === 'partial')).toHaveLength(11)
    expect(f.order.filter(id => id === 'p3')).toHaveLength(33)
    expect(f.order.filter(id => id !== 'p3')).toEqual(['p2', 'p4'])
    expect(f.lock.deleteIfUnchanged).toHaveBeenCalledTimes(11)
  })

  it('returns private NDJSON and defers resource cleanup until the stream has drained', async () => {
    const f = fixture()
    const release = vi.fn(async () => {})
    f.ctx.onCleanup(release)
    const response = await requestTranslation(f.service, f.ctx)
    await f.ctx.cleanup()
    expect(release).not.toHaveBeenCalled()
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    const events = (await response.text())
      .trim()
      .split('\n')
      .map(line => JSON.parse(line) as BookmarkTranslationEvent)
    expect(events[0]).toMatchObject({ type: 'start', language: 'zh-CN' })
    expect(events.at(-1)).toEqual({ type: 'done', status: 'complete' })
    await Promise.all(f.background)
    expect(release).toHaveBeenCalledOnce()
  })

  it.each(['deadline', 'request', 'reader'])('releases resources with a backed-up writer after %s cancellation', async kind => {
    const f = fixture()
    const deadline = new AbortController()
    const request = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal)
    const release = vi.fn(async () => {})
    f.ctx.onCleanup(release)
    try {
      const response = await requestTranslation(f.service, f.ctx, request.signal)
      await f.ctx.cleanup()
      await vi.waitFor(() => expect(f.lock.setIfAbsent).toHaveBeenCalledOnce())
      if (kind === 'deadline') deadline.abort(new DOMException('Deadline', 'TimeoutError'))
      else if (kind === 'request') request.abort()
      else await response.body!.cancel()
      await Promise.all(f.background)
      expect(f.lock.deleteIfUnchanged).toHaveBeenCalledOnce()
      expect(release).toHaveBeenCalledOnce()
      expect(f.model.chat).not.toHaveBeenCalled()
    } finally {
      timeout.mockRestore()
    }
  })
})
