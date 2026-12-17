import { computed, effectScope } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { BookmarkTranslationEvent } from '@slax-reader/contracts/bookmark-translation'
import { useBookmarkTranslation } from '~/composables/bookmark/useBookmarkTranslation'

const stream = vi.hoisted(() => vi.fn())
vi.mock('~/utils/request', () => ({ request: () => ({ stream }) }))

const language = 'zh-Hans'
const start = { type: 'start', language } as const
const complete = { type: 'done', status: 'complete' } as const
const first = { id: 'p1', source: 'Saved paragraph.', occurrence: 0, markers: [] }
const later = { id: 'p2', source: 'Later paragraph.', occurrence: 0, markers: [] }
const echo = (unit: typeof first, text: string) => ({ type: 'batch', language, units: [{ ...unit, text }] }) as const

function reply(...events: BookmarkTranslationEvent[]) {
  stream.mockResolvedValueOnce(async (receive: (text: string, done: boolean) => void) => {
    for (const event of events) receive(JSON.stringify(event) + '\n', false)
    receive('', true)
  })
}

function fixture() {
  const scope = effectScope()
  const translation = scope.run(() => useBookmarkTranslation(computed(() => ({ bookmark_uid: 'test-bookmark', body_version: 'v1' }))))!
  const nodes = [first, later].map((unit, index) => {
    const node = document.createElement('p')
    document.body.appendChild(node)
    const bounds = vi.spyOn(node, 'getBoundingClientRect').mockReturnValue({ top: 100 + index * 100, bottom: 150 + index * 100, height: 50, width: 150 } as DOMRect)
    return { node, unit, bounds, hints: [] }
  })
  translation.selectLanguage(language)
  translation.mode.value = 'bilingual'
  return { ...translation, nodes, stop: () => { scope.stop(); nodes.forEach(({ node }) => node.remove()) } }
}

beforeEach(() => { vi.useFakeTimers(); stream.mockReset() })
afterEach(() => vi.useRealTimers())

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
