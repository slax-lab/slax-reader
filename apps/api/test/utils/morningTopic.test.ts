import { describe, expect, test, vi } from 'vitest'

// Real centering needs full-size vectors; two-dimensional ones keep the geometry readable
vi.mock('../../src/utils/recommendationAlgorithms', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  center: (vector: number[]) => vector
}))

import { groupCandidates, topicSource, usableCandidates, type TopicArticle } from '../../src/utils/morningTopic'

const now = Date.parse('2026-12-27T00:00:00Z')
const HOUR = 3_600_000

function article(overrides: Partial<TopicArticle> = {}): TopicArticle {
  return {
    userId: 1,
    bookmarkId: 1,
    uuid: 'uuid-1',
    title: 'Memory prices',
    url: 'https://example.com/a',
    siteName: '',
    byline: '',
    publishedAt: new Date(now - HOUR).toISOString(),
    textKey: 'text/body/1.txt',
    ...overrides
  }
}

describe('topicSource', () => {
  test('uses the site host without www', () => {
    expect(topicSource(article({ url: 'https://www.huxiu.com/a/1' }))).toBe('huxiu.com')
  })

  test('separates accounts on a shared host by byline', () => {
    const source = (byline: string) => topicSource(article({ url: 'https://mp.weixin.qq.com/s?a=1', byline }))
    expect(source('A')).not.toBe(source('B'))
    expect(source(' A ')).toBe(source('A'))
  })

  test('treats shared-host articles without a byline as one source', () => {
    expect(topicSource(article({ url: 'https://mp.weixin.qq.com/s?a=1' }))).toBe('mp.weixin.qq.com')
  })
})

describe('usableCandidates', () => {
  test.each([
    ['older than the window', { publishedAt: new Date(now - 73 * HOUR).toISOString() }],
    ['published in the future', { publishedAt: new Date(now + 60_000).toISOString() }],
    ['without stored text', { textKey: '' }],
    ['with a blank title', { title: '  ' }],
    ['with a placeholder title', { title: '空白演示' }],
    ['with a placeholder title', { title: '没有幻灯片标题' }],
    ['with a placeholder title', { title: 'Untitled' }],
    ['with an unreadable URL', { url: 'not a url' }]
  ])('drops an article %s', (_name, overrides) => {
    expect(usableCandidates([article(overrides)], now)).toEqual([])
  })

  test('keeps the first of two copies that differ only by tracking parameters', () => {
    const first = article({ uuid: 'first', url: 'https://example.com/a?utm_source=rss' })
    const second = article({ uuid: 'second' })
    expect(usableCandidates([first, second], now)).toEqual([first])
  })
})

describe('groupCandidates', () => {
  const near = [
    [1, 0],
    [0.99, 0.1],
    [0.98, 0.15]
  ]
  const hosts = (names: string[]) => names.map((name, index) => article({ bookmarkId: index + 1, uuid: `u${index + 1}`, url: `https://${name}/${index}` }))
  const vectorsFor = (articles: TopicArticle[], values: number[][]) => new Map(articles.map((item, index) => [`a:${item.userId}:${item.bookmarkId}`, values[index]]))
  const ids = (groups: TopicArticle[][]) => groups.map(group => group.map(item => item.bookmarkId).sort((a, b) => a - b))

  test('groups close articles from several sources and leaves out an unrelated one', () => {
    const articles = hosts(['a.com', 'b.com', 'a.com', 'c.com'])
    expect(ids(groupCandidates(articles, vectorsFor(articles, [...near, [0, 1]])))).toEqual([[1, 2, 3]])
  })

  test('drops a group from one source', () => {
    const articles = hosts(['a.com', 'a.com', 'a.com'])
    expect(groupCandidates(articles, vectorsFor(articles, near))).toEqual([])
  })

  test('ignores an article without a vector', () => {
    const articles = hosts(['a.com', 'b.com', 'c.com'])
    const vectors = vectorsFor(articles, near)
    vectors.delete('a:1:3')
    expect(ids(groupCandidates(articles, vectors))).toEqual([[1, 2]])
  })

  test('puts an article in one group only', () => {
    // 1-2-3 is a chain: 2 is close to both ends, and the ends are not close to each other
    const angle = (degrees: number) => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
    const articles = hosts(['a.com', 'b.com', 'c.com', 'd.com'])
    const groups = groupCandidates(articles, vectorsFor(articles, [angle(0), angle(50), angle(100), angle(150)]))
    const used = groups.flat().map(item => item.bookmarkId)
    expect(new Set(used).size).toBe(used.length)
  })

  test('keeps the 8 closest articles of a crowded group', () => {
    const articles = hosts(Array.from({ length: 12 }, (_, index) => `s${index}.com`))
    const groups = groupCandidates(
      articles,
      vectorsFor(
        articles,
        articles.map(() => [1, 0])
      )
    )
    expect(groups[0]).toHaveLength(8)
  })

  test('returns at most 20 groups', () => {
    const articles = hosts(Array.from({ length: 50 }, (_, index) => `s${index}.com`))
    const basis = (index: number) => Array.from({ length: 25 }, (_, axis) => (axis === Math.floor(index / 2) ? 1 : 0))
    expect(
      groupCandidates(
        articles,
        vectorsFor(
          articles,
          articles.map((_, index) => basis(index))
        )
      )
    ).toHaveLength(20)
  })
})
