import { computed, createApp } from 'vue'

import type { BookmarkTranslationEvent } from '@slax-reader/contracts/bookmark-translation'
import { useBookmarkTranslation } from '~/composables/bookmark/useBookmarkTranslation'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const stream = vi.hoisted(() => vi.fn())
vi.mock('~/utils/request', () => ({ request: () => ({ stream }) }))

const language = 'zh-Hans'
const start = { type: 'start', language } as const
const complete = { type: 'done', status: 'complete' } as const
const busy = { type: 'done', status: 'busy', failed_ids: ['p2'] } as const
const first = { id: 'p1', source: 'Saved paragraph.', occurrence: 0, markers: [] }
const later = { id: 'p2', source: 'Later paragraph.', occurrence: 0, markers: [] }
const echo = (unit: typeof first, text: string) => ({ type: 'batch', language, units: [{ ...unit, text }] }) as const

function reply(...events: BookmarkTranslationEvent[]) {
  stream.mockResolvedValueOnce(response(events))
}

function response(events: BookmarkTranslationEvent[], wait?: Promise<void>) {
  return async (receive: (text: string, done: boolean) => void) => {
    if (wait) await wait
    for (const event of events) receive(JSON.stringify(event) + '\n', false)
    receive('', true)
  }
}

function fixture(sourceUnits = [first, later]) {
  let translation!: ReturnType<typeof useBookmarkTranslation>
  const app = createApp({ setup() {
    translation = useBookmarkTranslation(computed(() => ({ bookmark_uid: 'test-bookmark', body_version: 'v1' })))
    return () => null
  } })
  app.mount(document.createElement('div'))
  const nodes = sourceUnits.map((unit, index) => {
    const node = document.createElement('p')
    document.body.appendChild(node)
    const bounds = vi.spyOn(node, 'getBoundingClientRect').mockReturnValue({ top: 100 + index * 100, bottom: 150 + index * 100, height: 50, width: 150 } as DOMRect)
    return { node, unit, bounds, hints: [] }
  })
  translation.selectLanguage(language)
  translation.mode.value = 'bilingual'
  return { ...translation, nodes, stop: () => { app.unmount(); nodes.forEach(({ node }) => node.remove()) } }
}

beforeEach(() => { vi.useFakeTimers(); stream.mockReset(); vi.stubGlobal('Worker', undefined) })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('sends visible missing units and keeps earlier results on scroll back', async () => {
  const view = fixture()
  try {
    view.nodes[1]!.bounds.mockReturnValueOnce({ top: window.innerHeight + 10, bottom: window.innerHeight + 50, height: 40, width: 100 } as DOMRect)
    reply(start, echo(first, '已保存的段落。'), complete)
    view.setVisible(view.nodes)
    await vi.advanceTimersByTimeAsync(65)
    expect(stream.mock.calls[0][0].body.units.map(({ id }: { id: string }) => id)).toEqual(['p1'])

    reply(start, echo(later, '后面的段落。'), complete)
    view.setVisible([view.nodes[1]!])
    await vi.advanceTimersByTimeAsync(65)
    expect([...view.units.value.keys()]).toEqual(['p1', 'p2'])

    view.setVisible([view.nodes[0]!])
    await vi.advanceTimersByTimeAsync(65)
    expect(stream).toHaveBeenCalledTimes(2)
  } finally { view.stop() }
})

it('keeps English, Japanese and general-prompt work in separate Simplified Chinese batches', async () => {
  const unknown = { ...later, id: 'p3' }
  vi.stubGlobal('Worker', class {
    onmessage?: (event: { data: unknown }) => void
    constructor() { queueMicrotask(() => this.onmessage?.({ data: { ready: true } })) }
    postMessage({ request }: { request: number }) {
      queueMicrotask(() => this.onmessage?.({ data: { request, skipped: [], sourceLanguages: { p1: 'en', p2: 'ja' } } }))
    }
    terminate() {}
  })
  const view = fixture([first, later, unknown])
  try {
    reply(start, echo(first, '英文译文。'), complete)
    reply(start, echo(later, '日文译文。'), complete)
    reply(start, echo(unknown, '其他译文。'), complete)
    view.setVisible(view.nodes)
    await vi.advanceTimersByTimeAsync(260)
    expect(stream.mock.calls.map(([{ body }]) => [body.source_language, body.units.map(({ id }: { id: string }) => id)])).toEqual([
      ['en', ['p1']], ['ja', ['p2']], [undefined, ['p3']]
    ])
    expect([...view.units.value.keys()]).toEqual(['p1', 'p2', 'p3'])
  } finally { view.stop() }
})

it('returns to Original for an ineligible snapshot and waits when an eligible snapshot viewport is empty', async () => {
  const view = fixture()
  try {
    view.setVisible([], false)
    await vi.advanceTimersByTimeAsync(65)
    expect(view.mode.value).toBe('original')
    expect(view.completion.value).toMatchObject({ status: 'unavailable', reason: 'unsupported_prose' })
    expect(stream).not.toHaveBeenCalled()

    view.selectLanguage(language)
    view.mode.value = 'bilingual'
    view.setVisible([], true)
    await vi.advanceTimersByTimeAsync(65)
    expect(view.mode.value).toBe('bilingual')
    expect(view.completion.value).toBeUndefined()
    expect(stream).not.toHaveBeenCalled()

    reply(start, echo(first, '已保存的段落。'), complete)
    view.setVisible([view.nodes[0]!], true)
    await vi.advanceTimersByTimeAsync(65)
    expect(stream).toHaveBeenCalledTimes(1)
  } finally { view.stop() }
})

it('retains a successful paragraph after a partial response and retries only the missing paragraph', async () => {
  const view = fixture()
  try {
    reply(start, echo(first, '已保存的段落。'), { type: 'done', status: 'partial', failed_ids: ['p2'] })
    view.setVisible(view.nodes)
    await vi.advanceTimersByTimeAsync(65)
    expect(view.paragraphs.value.get('p2')).toBe('failed')
    reply(start, echo(later, '后面的段落。'), complete)
    view.retry('p2')
    await vi.advanceTimersByTimeAsync(65)
    expect(stream.mock.calls[1][0].body.units.map(({ id }: { id: string }) => id)).toEqual(['p2'])
    expect(view.units.value.size).toBe(2)
  } finally { view.stop() }
})

it('keeps one pending request per language and displays only the selected language', async () => {
  const view = fixture()
  const chinese = Promise.withResolvers<void>()
  const english = Promise.withResolvers<void>()
  try {
    stream.mockResolvedValueOnce(response([start, echo(first, '中文译文。'), complete], chinese.promise))
    stream.mockResolvedValueOnce(response([
      { type: 'batch', language: 'en', units: [{ ...first, text: 'English translation.' }] }, complete
    ], english.promise))
    view.setVisible([view.nodes[0]!])
    await vi.advanceTimersByTimeAsync(65)
    view.selectLanguage('en')
    await vi.advanceTimersByTimeAsync(65)
    view.selectLanguage(language)
    await vi.advanceTimersByTimeAsync(65)
    expect(stream.mock.calls.map(([request]) => request.body.target_language)).toEqual([language, 'en'])
    expect(stream.mock.calls[0][0].signal.aborted).toBe(false)
    expect(view.paragraphs.value.get(first.id)).toBe('loading')

    english.resolve()
    await vi.advanceTimersByTimeAsync(65)
    expect(view.units.value.size).toBe(0)
    chinese.resolve()
    await vi.advanceTimersByTimeAsync(65)
    expect(view.units.value.get(first.id)?.text).toBe('中文译文。')
    view.selectLanguage('en')
    await vi.advanceTimersByTimeAsync(65)
    expect(view.units.value.get(first.id)?.text).toBe('English translation.')
    expect(stream).toHaveBeenCalledTimes(2)
  } finally { view.stop() }
})

it('cancels both pending languages when the reader turns translation off', async () => {
  const view = fixture()
  const pending = Promise.withResolvers<void>()
  try {
    stream.mockResolvedValueOnce(response([start, echo(first, '旧译文。'), complete], pending.promise))
    stream.mockResolvedValueOnce(response([complete], pending.promise))
    view.setVisible([view.nodes[0]!])
    await vi.advanceTimersByTimeAsync(65)
    view.selectLanguage('en')
    await vi.advanceTimersByTimeAsync(65)
    view.mode.value = 'original'
    expect(stream.mock.calls.map(([request]) => request.signal.aborted)).toEqual([true, true])
    pending.resolve()
    await vi.advanceTimersByTimeAsync(65)
    view.selectLanguage(language)
    expect(view.units.value.size).toBe(0)
    expect(view.paragraphs.value.size).toBe(0)
  } finally { view.stop() }
})

it('rechecks only unresolved busy paragraphs when their source is visible again', async () => {
  const view = fixture()
  try {
    reply(start, echo(first, '已缓存。'), busy)
    view.setVisible(view.nodes)
    await vi.advanceTimersByTimeAsync(65)
    expect(view.paragraphs.value.get(later.id)).toBe('loading')
    view.setVisible([view.nodes[0]!])
    await vi.advanceTimersByTimeAsync(5000)
    expect(stream).toHaveBeenCalledTimes(1)

    reply(start, { type: 'batch', language, units: [{ ...later, text: '缓存命中。', origin: 'cache' }] }, complete)
    view.setVisible(view.nodes)
    await vi.advanceTimersByTimeAsync(65)
    expect(stream.mock.calls[1][0].body.units).toEqual([later])
    expect(view.units.value.get(later.id)?.origin).toBe('cache')
    expect(view.paragraphs.value.has(later.id)).toBe(false)
  } finally { view.stop() }
})

it('derives the same-language message from the current viewport and target', async () => {
  vi.stubGlobal('Worker', class {
    onmessage?: (event: { data: { ready: boolean } | { request: number; skipped: string[] } }) => void
    constructor() { queueMicrotask(() => this.onmessage?.({ data: { ready: true } })) }
    postMessage({ request, language, targets }: { request: number; language: string; targets: { id: string }[] }) {
      const skipped = targets.filter(({ id }) => id === (language === 'en' ? first.id : later.id)).map(({ id }) => id)
      queueMicrotask(() => this.onmessage?.({ data: { request, skipped } }))
    }
    terminate() {}
  })
  const view = fixture()
  try {
    reply(start, echo(first, '已有译文。'), complete)
    view.setVisible([view.nodes[0]!])
    await vi.advanceTimersByTimeAsync(65)
    view.setVisible([view.nodes[1]!])
    await vi.advanceTimersByTimeAsync(65)
    expect(view.completion.value?.reason).toBe('same_language')

    view.selectLanguage('en')
    view.setVisible([view.nodes[0]!])
    await vi.advanceTimersByTimeAsync(65)
    expect(view.completion.value?.reason).toBe('same_language')
    view.selectLanguage(language)
    expect(view.completion.value?.reason).toBeUndefined()
    expect(view.units.value.get(first.id)?.text).toBe('已有译文。')

    view.setVisible([view.nodes[1]!])
    expect(view.completion.value?.reason).toBe('same_language')
    view.setVisible([])
    expect(view.completion.value?.reason).toBeUndefined()
    view.setVisible(view.nodes)
    expect(view.completion.value?.reason).toBeUndefined()
    expect(stream).toHaveBeenCalledTimes(1)
  } finally { view.stop() }
})

it('hides in-flight loading offscreen and restores it without restarting the request', async () => {
  const view = fixture()
  const pending = Promise.withResolvers<void>()
  try {
    stream.mockResolvedValueOnce(response([start, echo(first, '收到译文。'), complete], pending.promise))
    view.setVisible([view.nodes[0]!])
    await vi.advanceTimersByTimeAsync(65)
    expect(view.paragraphs.value.get(first.id)).toBe('loading')
    view.setVisible([])
    expect(view.paragraphs.value.get(first.id)).toBe('offscreen')
    expect(view.status.value).toBe('idle')
    expect(stream.mock.calls[0][0].signal.aborted).toBe(false)
    view.setVisible([view.nodes[0]!])
    expect(view.paragraphs.value.get(first.id)).toBe('loading')
    pending.resolve()
    await vi.advanceTimersByTimeAsync(65)
    expect(stream).toHaveBeenCalledTimes(1)
    expect(view.units.value.get(first.id)?.text).toBe('收到译文。')
  } finally { view.stop() }
})

it('stops after two busy rechecks and offers the existing manual retry', async () => {
  const view = fixture()
  try {
    for (let attempt = 0; attempt < 3; attempt++) reply(start, busy)
    view.setVisible([view.nodes[1]!])
    await vi.advanceTimersByTimeAsync(65)
    expect(stream).toHaveBeenCalledTimes(1)
    for (const expected of [2, 3]) {
      view.setVisible([])
      expect(view.paragraphs.value.get(later.id)).toBe('offscreen')
      expect(view.status.value).toBe('idle')
      await vi.advanceTimersByTimeAsync(1600)
      expect(stream).toHaveBeenCalledTimes(expected - 1)
      view.setVisible([view.nodes[1]!])
      expect(view.paragraphs.value.get(later.id)).toBe('loading')
      await vi.advanceTimersByTimeAsync(65)
      expect(stream).toHaveBeenCalledTimes(expected)
    }
    expect(view.paragraphs.value.get(later.id)).toBe('failed')
    view.setVisible(view.nodes.slice(1))
    await vi.advanceTimersByTimeAsync(12000)
    expect(stream).toHaveBeenCalledTimes(3)

    reply(start, echo(later, '手动重试成功。'), complete)
    view.retry(later.id)
    await vi.advanceTimersByTimeAsync(65)
    expect(stream).toHaveBeenCalledTimes(4)
    expect(view.units.value.get(later.id)?.text).toBe('手动重试成功。')
  } finally { view.stop() }
})
