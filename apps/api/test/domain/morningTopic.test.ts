import { beforeEach, describe, expect, test, vi } from 'vitest'

// Real centering needs full-size vectors; short ones keep the geometry readable
vi.mock('@/utils/recommendationAlgorithms', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  center: (vector: number[]) => vector
}))

import { MorningTopicService } from '@/domain/morningTopic'
import type { MorningTopic, TopicArticle } from '@/utils/morningTopic'

const now = Date.parse('2026-12-27T00:00:00Z')
const HOUR = 3_600_000

let candidates: TopicArticle[]
let vectors: Map<string, number[]>
let texts: Map<string, string>
/** The model's answer to one prompt; tests replace it. */
let answer: (prompt: string) => unknown
let prompts: string[]
let period: Date[]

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
  vectors.set(
    `a:1:${id}`,
    Array.from({ length: 4 }, (_, axis) => (axis === group ? 1 : 0))
  )
  texts.set(`text/${id}`, `Body of article ${id}.`)
  return article
}

const both = (text: string) => ({ zh: `${text}中`, en: text })
const reply = (numbers: number[]) => ({ same_topic: true, title: both('Title'), summary: both('Summary'), articles: numbers.map(n => ({ n, ...both(`About ${n}`) })) })

const service = () =>
  new MorningTopicService(
    {
      getCandidates: async (_owners: number[], since: Date, until: Date, limit: number) => {
        period = [since, until]
        return candidates.slice(0, limit)
      }
    } as never,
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
    expect(period).toEqual([new Date(now - 72 * HOUR), new Date(now)])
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
    [
      'an article without an English description',
      {
        ...reply([1, 2]),
        articles: [
          { n: 1, ...both('x') },
          { n: 2, zh: '中' }
        ]
      }
    ],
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

describe('MorningTopicService.match', () => {
  const READER = 7
  let saves: { bookmarkId: number; title: string; url: string }[]
  let profile: { centered: number[] } | null
  let readVectors: () => Promise<Map<string, number[]>>
  let savesSince: Date | undefined

  const axis = (index: number) => Array.from({ length: 4 }, (_, position) => (position === index ? 1 : 0))

  /** A topic on one axis; article ids are `first`, `first + 1` and so on. */
  function topic(id: string, first: number, group: number, size = 2, language: 'zh' | 'en' = 'en'): MorningTopic {
    const articles = Array.from({ length: size }, (_, offset) => {
      const number = first + offset
      vectors.set(`a:1:${number}`, axis(group))
      return {
        userId: 1,
        bookmarkId: number,
        uuid: `uuid-${number}`,
        title: `Title ${number}`,
        url: `https://site${number}.com/a`,
        siteName: '',
        byline: '',
        publishedAt: new Date(now).toISOString(),
        source: `site${number}.com`,
        language,
        description: both('x')
      }
    })
    return { id, title: both(id), summary: both(id), articles }
  }

  function save(bookmarkId: number, vector: number[], url = `https://saved.com/${bookmarkId}`) {
    saves.push({ bookmarkId, title: `Save ${bookmarkId}`, url })
    vectors.set(`a:${READER}:${bookmarkId}`, vector)
  }

  const matcher = () =>
    new MorningTopicService(
      {
        getRecentSaves: async (_user: number, since: Date, limit: number) => {
          savesSince = since
          return saves.slice(0, limit)
        }
      } as never,
      { readArticles: () => readVectors(), readArticleProfile: async () => profile } as never,
      {} as never,
      (() => {
        throw new Error('matching must not use a model')
      }) as never
    )

  beforeEach(() => {
    saves = []
    profile = null
    savesSince = undefined
    readVectors = async () => vectors
  })

  test('chooses the topic closest to the recent saves and names the closest save', async () => {
    save(50, axis(1))
    save(51, [0, 0.8, 0.6, 0])
    const match = await matcher().match(READER, 'zh', [topic('far', 1, 0), topic('near', 11, 1)], [], now)
    expect(match).toMatchObject({ topic_id: 'near', reason: 'saves', related_save: { title: 'Save 50', url: 'https://saved.com/50' } })
    expect(match.scores.map(score => score.topic_id)).toEqual(['near', 'far'])
    expect(match.scores[0].score).toBeCloseTo(1)
    expect(savesSince).toEqual(new Date(now - 90 * 24 * HOUR))
  })

  test('scores by the closest save, so one new interest is enough beside many others', async () => {
    save(50, axis(1))
    for (let id = 60; id < 80; id++) save(id, axis(2))
    expect((await matcher().match(READER, 'zh', [topic('near', 11, 1)], [], now)).scores[0].score).toBeCloseTo(1)
  })

  test('gives no topic when nothing fits, and still reports the scores', async () => {
    save(50, axis(3))
    expect(await matcher().match(READER, 'zh', [topic('far', 1, 0)], [], now)).toEqual({
      topic_id: null,
      reason: 'no_match',
      related_save: null,
      scores: [{ topic_id: 'far', score: 0 }]
    })
  })

  test('uses the average preference without a recent save', async () => {
    profile = { centered: axis(1) }
    expect(await matcher().match(READER, 'zh', [topic('far', 1, 0), topic('near', 11, 1)], [], now)).toMatchObject({ topic_id: 'near', reason: 'average', related_save: null })
  })

  test('gives a reader without any history the topic with the most sources', async () => {
    const wide = topic('wide', 11, 1, 3)
    const oneSiteMore = topic('repeated', 21, 2, 4)
    for (const article of oneSiteMore.articles.slice(1)) article.source = 'site22.com'
    expect(await matcher().match(READER, 'zh', [topic('small', 1, 0), oneSiteMore, wide], [], now)).toMatchObject({ topic_id: 'wide', reason: 'cold_start', related_save: null })
  })

  test('skips a topic when half of its articles were delivered', async () => {
    save(50, axis(1))
    const near = topic('near', 11, 1, 4)
    expect((await matcher().match(READER, 'zh', [near], ['https://site11.com/a', 'https://site12.com/a?utm_source=x'], now)).topic_id).toBeNull()
    expect((await matcher().match(READER, 'zh', [near], ['https://site11.com/a'], now)).topic_id).toBe('near')
  })

  test('recognizes a delivered article that another Collection now supplies', async () => {
    save(50, axis(1))
    const near = topic('near', 11, 1)
    for (const article of near.articles) article.uuid = `other-${article.uuid}`
    expect((await matcher().match(READER, 'zh', [near], ['https://site11.com/a'], now)).topic_id).toBeNull()
  })

  test('skips a topic when half of its articles were delivered or saved', async () => {
    save(50, axis(1), 'https://site11.com/a?utm_source=x')
    const near = topic('near', 11, 1, 4)
    expect((await matcher().match(READER, 'zh', [near], [], now)).topic_id).toBe('near')
    expect((await matcher().match(READER, 'zh', [near], ['https://site12.com/a'], now)).topic_id).toBeNull()
  })

  test('needs 2 English articles for a reader with an English interface', async () => {
    save(50, axis(1))
    const mixed = topic('mixed', 11, 1, 3)
    mixed.articles[0].language = 'zh'
    mixed.articles[1].language = 'zh'
    expect((await matcher().match(READER, 'en', [mixed], [], now)).topic_id).toBeNull()
    mixed.articles[1].language = 'en'
    expect((await matcher().match(READER, 'en', [mixed], [], now)).topic_id).toBe('mixed')
  })

  test('fails when vectors cannot be read instead of treating the reader as new', async () => {
    save(50, axis(1))
    readVectors = async () => {
      throw new Error('index unavailable')
    }
    await expect(matcher().match(READER, 'zh', [topic('near', 11, 1)], [], now)).rejects.toThrow('index unavailable')
  })

  test('ignores a topic whose articles have no vector', async () => {
    save(50, axis(1))
    const lost = topic('lost', 11, 1)
    vectors.delete('a:1:11')
    vectors.delete('a:1:12')
    expect(await matcher().match(READER, 'zh', [lost], [], now)).toMatchObject({ topic_id: null, reason: 'no_match', scores: [] })
  })
})
