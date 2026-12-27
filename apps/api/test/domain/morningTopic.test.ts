import { beforeEach, describe, expect, test, vi } from 'vitest'

// Real centering needs full-size vectors; short ones keep the geometry readable
vi.mock('@/utils/recommendationAlgorithms', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  center: (vector: number[]) => vector
}))

import { MorningTopicService } from '@/domain/morningTopic'
import type { TopicArticle } from '@/utils/morningTopic'

const now = Date.parse('2026-12-27T00:00:00Z')
const HOUR = 3_600_000

let candidates: TopicArticle[]
let vectors: Map<string, number[]>
let texts: Map<string, string>
/** The model's answer to one prompt; tests replace it. */
let answer: (prompt: string) => unknown
let prompts: string[]

/** Topic `group` holds articles whose vectors are identical, so groups never mix. */
function add(id: number, group: number, overrides: Partial<TopicArticle> = {}) {
  const article: TopicArticle = {
    userId: 1,
    bookmarkId: id,
    uuid: `uuid-${id}`,
    title: `Title ${id}`,
    url: `https://site${id}.com/a`,
    siteName: '',
    byline: '',
    publishedAt: new Date(now - HOUR).toISOString(),
    textKey: `text/${id}`,
    ...overrides
  }
  candidates.push(article)
  vectors.set(`a:1:${id}`, Array.from({ length: 4 }, (_, axis) => (axis === group ? 1 : 0)))
  texts.set(`text/${id}`, `Body of article ${id}.`)
  return article
}

const both = (text: string) => ({ zh: `${text}中`, en: text })
const reply = (numbers: number[]) => ({ same_topic: true, title: both('Title'), summary: both('Summary'), articles: numbers.map(n => ({ n, ...both(`About ${n}`) })) })

const service = () =>
  new MorningTopicService(
    { getCandidates: async (_owners: number[], _since: Date, limit: number) => candidates.slice(0, limit) } as never,
    { readArticles: async () => vectors } as never,
    {
      getBookmarkContent: async (key: string) => {
        const text = texts.get(key)
        if (text === undefined) throw new Error('missing object')
        return text
      }
    } as never,
    () =>
      ({
        chat: async (contents: { parts: { text: string }[] }[]) => {
          const prompt = contents[0].parts[0].text
          prompts.push(prompt)
          const value = answer(prompt)
          return { text: typeof value === 'string' ? value : JSON.stringify(value) }
        }
      }) as never
  )

beforeEach(() => {
  candidates = []
  vectors = new Map()
  texts = new Map()
  prompts = []
  answer = () => reply([1, 2])
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

describe('MorningTopicService.build', () => {
  test('returns the text of the model with the stored URLs', async () => {
    add(1, 0)
    add(2, 0)
    const build = await service().build([1], now)
    expect(build.counts).toEqual({ candidates: 2, without_vector: 0, groups: 1, declined: 0, failed: 0 })
    expect(build.generated_at).toBe('2026-12-27T00:00:00.000Z')
    expect(build.topics).toHaveLength(1)
    expect(build.topics[0]).toMatchObject({ title: both('Title'), summary: both('Summary') })
    expect(build.topics[0].articles.map(item => [item.url, item.source, item.description.en])).toEqual([
      ['https://site1.com/a', 'site1.com', 'About 1'],
      ['https://site2.com/a', 'site2.com', 'About 2']
    ])
    expect(JSON.stringify(build)).not.toContain('text/1')
  })

  test('gives one set of articles the same id in any order', async () => {
    add(1, 0)
    add(2, 0)
    const first = await service().build([1], now)
    candidates.reverse()
    const second = await service().build([1], now)
    expect(first.topics[0].id).toMatch(/^[0-9a-f]{16}$/)
    expect(second.topics[0].id).toBe(first.topics[0].id)
  })

  test.each([
    ['an unknown article', reply([1, 3])],
    ['a repeated article', reply([1, 1])],
    ['an article without an English description', { ...reply([1, 2]), articles: [{ n: 1, ...both('x') }, { n: 2, zh: '中' }] }],
    ['a blank title', { ...reply([1, 2]), title: { zh: ' ', en: 'Title' } }],
    ['text that is not JSON', 'Sorry'],
    ['null', 'null']
  ])('rejects a reply with %s', async (_name, value) => {
    add(1, 0)
    add(2, 0)
    answer = () => value
    const build = await service().build([1], now)
    expect(build.topics).toEqual([])
    expect(build.counts).toMatchObject({ failed: 1, declined: 0 })
  })

  test('rejects a reply with more than 5 articles', async () => {
    for (let id = 1; id <= 6; id++) add(id, 0)
    answer = () => reply([1, 2, 3, 4, 5, 6])
    expect((await service().build([1], now)).counts.failed).toBe(1)
  })

  test('declines a group that the model does not see as one topic', async () => {
    add(1, 0)
    add(2, 0)
    answer = () => ({ same_topic: false })
    expect((await service().build([1], now)).counts).toMatchObject({ declined: 1, failed: 0 })
  })

  test('declines a topic that keeps one source', async () => {
    add(1, 0, { url: 'https://a.com/1' })
    add(2, 0, { url: 'https://a.com/2' })
    add(3, 0)
    expect((await service().build([1], now)).counts).toMatchObject({ declined: 1, failed: 0 })
  })

  test('keeps the other topics when one model request fails', async () => {
    for (let id = 1; id <= 6; id++) add(id, Math.floor((id - 1) / 2))
    answer = prompt => {
      if (prompt.includes('Title 3')) throw new Error('provider unavailable')
      return reply([1, 2])
    }
    const build = await service().build([1], now)
    expect(build.topics.map(topic => topic.articles[0].bookmarkId).sort()).toEqual([1, 5])
    expect(build.counts.failed).toBe(1)
  })

  test('skips an article without a vector', async () => {
    for (let id = 1; id <= 3; id++) add(id, 0)
    vectors.delete('a:1:3')
    const build = await service().build([1], now)
    expect(build.counts.without_vector).toBe(1)
    expect(build.topics).toHaveLength(1)
  })

  test('leaves out an article whose text cannot be read or is empty', async () => {
    for (let id = 1; id <= 4; id++) add(id, 0)
    texts.delete('text/1')
    texts.set('text/2', '   ')
    const build = await service().build([1], now)
    expect(prompts[0]).not.toContain('Title 1')
    expect(prompts[0]).not.toContain('Title 2')
    expect(build.topics[0].articles.map(item => item.bookmarkId)).toEqual([3, 4])
  })

  test('asks for no topic when one readable source remains', async () => {
    add(1, 0)
    add(2, 0)
    texts.delete('text/1')
    const build = await service().build([1], now)
    expect(prompts).toEqual([])
    expect(build.counts.declined).toBe(1)
  })

  test('sends at most 6,000 characters of each article', async () => {
    add(1, 0)
    add(2, 0)
    texts.set('text/1', `${'a'.repeat(6000)}TAIL`)
    await service().build([1], now)
    expect(prompts[0]).toContain('a'.repeat(6000))
    expect(prompts[0]).not.toContain('TAIL')
  })

  test('names the language of each article', async () => {
    add(1, 0)
    add(2, 0)
    texts.set('text/1', '存储芯片的价格在 2026 年底分化，DRAM 仍在涨。')
    expect((await service().build([1], now)).topics[0].articles.map(item => item.language)).toEqual(['zh', 'en'])
  })
})
