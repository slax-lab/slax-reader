import { computed, effectScope } from 'vue'

import type { BookmarkTranslationEvent } from '@slax-reader/contracts/bookmark-translation'
import { useBookmarkTranslation } from '~/composables/bookmark/useBookmarkTranslation'
import { expect, it, vi } from 'vitest'

const stream = vi.hoisted(() => vi.fn())
vi.mock('~/utils/request', () => ({ request: () => ({ stream }) }))

const language = 'zh-CN'
const start = { type: 'start', language } as const
const done = { type: 'done', status: 'partial' } as const
const unit = { id: 'p1', source: 'Saved paragraph.', occurrence: 0, text: '已保存的段落。' }

function reply(...events: BookmarkTranslationEvent[]) {
  stream.mockResolvedValueOnce(async (receive: (text: string, done: boolean) => void) => {
    for (const event of events) receive(JSON.stringify(event) + '\n', false)
    receive('', true)
  })
}

it('replaces stale IDs when the same language resumes with a new unit mapping', async () => {
  const scope = effectScope()
  const translation = scope.run(() => useBookmarkTranslation(computed(() => ({ bookmark_uid: 'test-bookmark', body_version: 'v1' }))))!
  try {
    reply(start, { type: 'batch', language, units: [unit] }, done)
    await translation.start()
    expect([...translation.units.value.keys()]).toEqual(['p1'])

    reply(start,
      { type: 'batch', language, units: [{ ...unit, id: 'p2' }] },
      { type: 'batch', language, units: [{ ...unit, id: 'p3', source: 'New paragraph.' }] },
      { type: 'done', status: 'complete' })
    await translation.start()
    expect([...translation.units.value.keys()]).toEqual(['p2', 'p3'])
    expect(translation.status.value).toBe('complete')
  } finally {
    scope.stop()
  }
})

it('returns to Original and removes previous units when the snapshot already matches the target language', async () => {
  const scope = effectScope()
  const translation = scope.run(() => useBookmarkTranslation(computed(() => ({ bookmark_uid: 'test-bookmark', body_version: 'v1' }))))!
  try {
    reply(start, { type: 'batch', language, units: [unit] }, done)
    await translation.start()
    translation.mode.value = 'bilingual'

    const alreadySame = { type: 'done', status: 'complete', reason: 'same_language' } as const
    reply(start, alreadySame)
    await translation.start()
    expect(translation.completion.value).toEqual(alreadySame)
    expect(translation.units.value.size).toBe(0)
    expect(translation.mode.value).toBe('original')
  } finally {
    scope.stop()
  }
})
