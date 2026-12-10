import { describe, expect, test } from 'vitest'
import {
  articleIdentity,
  decodeEntities,
  decodeDiscoveryVectors,
  discoveryBaseScores,
  discoveryCover,
  discoveryExcerpt,
  discoveryPublishedAt,
  discoveryWeekStart,
  encodeDiscoveryVectors,
  isDiscoveryEligible,
  minMax,
  orderDiscoveryCollections,
  personalizedScores,
  rankDiscoveryArticles,
  type DiscoveryPoolEntry
} from '../../src/utils/discoveryRanking'

const DAY = 86_400_000
const now = Date.parse('2026-12-07T12:00:00Z')
const ago = (days: number) => new Date(now - days * DAY)

const entry = (id: number, patch: Partial<DiscoveryPoolEntry> = {}): DiscoveryPoolEntry => ({
  id,
  member_count: 20,
  week_count: 5,
  subscriber_count: 0,
  last_added_at: ago(1),
  newest_published_at: ago(1),
  followed: false,
  ...patch
})

describe('Discover pool eligibility', () => {
  test('requires five readable members and an addition within 90 days', () => {
    expect(isDiscoveryEligible(entry(1, { member_count: 5, last_added_at: ago(90) }), now)).toBe(true)
    expect(isDiscoveryEligible(entry(1, { member_count: 4 }), now)).toBe(false)
    expect(isDiscoveryEligible(entry(1, { last_added_at: ago(91) }), now)).toBe(false)
    expect(isDiscoveryEligible(entry(1, { last_added_at: null }), now)).toBe(false)
  })
})

describe('Discover base score', () => {
  test('ranks a Collection with more additions this week and a newer article higher', () => {
    const backfill = entry(1, { member_count: 700, week_count: 2, last_added_at: ago(0), newest_published_at: ago(20) })
    const steady = entry(2, { week_count: 20, last_added_at: ago(0), newest_published_at: ago(0) })
    const scores = discoveryBaseScores([backfill, steady], now)
    expect(scores.get(2)!).toBeGreaterThan(scores.get(1)! + 0.4)
  })

  test('keeps every term bounded and treats an all-zero pool as zero activity and popularity', () => {
    const scores = discoveryBaseScores([entry(1, { week_count: 0, newest_published_at: ago(0) }), entry(2, { week_count: 0, newest_published_at: ago(60) })], now)
    expect(scores.get(1)).toBeCloseTo(0.3, 10)
    expect(scores.get(2)!).toBeLessThan(0.01)
    const full = discoveryBaseScores([entry(3, { week_count: 9, subscriber_count: 50, newest_published_at: ago(0) })], now)
    expect(full.get(3)).toBeCloseTo(1, 10)
  })

  test('gives a handful of subscribers only a small bonus', () => {
    const scores = discoveryBaseScores([entry(1, { subscriber_count: 2 }), entry(2, { subscriber_count: 0 })], now)
    expect(scores.get(1)! - scores.get(2)!).toBeCloseTo((0.2 * Math.log1p(2)) / Math.log1p(50), 10)
    expect(scores.get(1)! - scores.get(2)!).toBeLessThan(0.06)
  })

  test('min-max normalization maps identical values to zero', () => {
    expect([
      ...minMax(
        new Map([
          [1, 0.4],
          [2, 0.4]
        ])
      ).values()
    ]).toEqual([0, 0])
    expect([
      ...minMax(
        new Map([
          [1, 0.25],
          [2, 0.75],
          [3, 0.5]
        ])
      ).values()
    ]).toEqual([0, 1, 0.5])
  })
})

describe('Discover Collection ordering', () => {
  test('diversifies near-duplicate Collections with MMR', () => {
    const items = [entry(1), entry(2), entry(3)]
    const scores = new Map([
      [1, 0.9],
      [2, 0.88],
      [3, 0.8]
    ])
    const vectors = new Map([
      [1, [1, 0]],
      [2, [0.999, 0.04]],
      [3, [0, 1]]
    ])
    expect(orderDiscoveryCollections(items, scores, vectors).map(item => item.id)).toEqual([1, 3, 2])
  })

  test('falls back to score order without vectors and keeps subscribed Collections last', () => {
    const items = [entry(1, { followed: true }), entry(2), entry(3)]
    const scores = new Map([
      [1, 0.99],
      [2, 0.5],
      [3, 0.7]
    ])
    expect(orderDiscoveryCollections(items, scores, null).map(item => item.id)).toEqual([3, 2, 1])
  })

  test('moves a Collection that resembles the reader ahead of its base position', () => {
    const base = new Map([
      [1, 0.9],
      [2, 0.5],
      [3, 0.4]
    ])
    const vectors = new Map([
      [1, [1, 0]],
      [2, [0, 1]],
      [3, [0.7, 0.7]]
    ])
    const scores = personalizedScores(base, [0, 1], vectors)
    expect(scores.get(2)!).toBeGreaterThan(scores.get(1)!)
    const order = orderDiscoveryCollections([entry(1), entry(2), entry(3)], scores, vectors).map(item => item.id)
    expect(order[0]).toBe(2)
  })

  test('gives a Collection without a vector no affinity', () => {
    const scores = personalizedScores(
      new Map([
        [1, 0.5],
        [2, 0.5]
      ]),
      [1, 0],
      new Map([[1, [1, 0]]])
    )
    expect(scores.get(2)).toBeCloseTo(0.2, 10)
  })
})

describe('Discover text and time cleanup', () => {
  test('decodes stored character references, including double encoding', () => {
    expect(decodeEntities('涉税争议的&quot;新赛道&quot;')).toBe('涉税争议的"新赛道"')
    expect(decodeEntities('A &amp;amp; B &#39;x&#39; &#x4e2d;')).toBe("A & B 'x' 中")
    expect(decodeEntities('&unknown; & plain')).toBe('&unknown; & plain')
  })

  test('drops a WeChat minute-only excerpt and uses that earlier minute as the publication time', () => {
    expect(discoveryExcerpt('2026-12-01 10:36')).toBe('')
    expect(discoveryExcerpt('他们把行李搬回了县城 &amp; 学校。')).toBe('他们把行李搬回了县城 & 学校。')
    expect(discoveryExcerpt('Vladimir Hedrih · 2026-12-07 22:00 北京时间 · psypost.org A study of students with problematic short-vi')).toBe('A study of students with problematic short-vi…')
    expect(discoveryExcerpt('智东西 · 2026-12-07 19:39 北京时间 · 36kr.com 智东西12月7日报道。')).toBe('智东西12月7日报道。')
    expect(discoveryExcerpt('')).toBe('')
    expect(discoveryExcerpt('长'.repeat(1000))).toBe(`${'长'.repeat(400)}…`)
    expect(discoveryPublishedAt('2026-12-01 10:36', '2026-12-07T08:50:00Z').toISOString()).toBe('2026-12-01T02:36:00.000Z')
    expect(discoveryPublishedAt('2026-12-09 10:36', '2026-12-07T08:50:00Z').toISOString()).toBe('2026-12-07T08:50:00.000Z')
    expect(discoveryPublishedAt('正文摘要', '2026-12-07T08:50:00Z').toISOString()).toBe('2026-12-07T08:50:00.000Z')
  })
})

describe('Discover pool vectors', () => {
  test('round-trip through base64 Float32 at single precision', () => {
    const vectors = new Map([
      [20, [0.1, -0.25, 1]],
      [30, [0, 0.5, -1]]
    ])
    const encoded = encodeDiscoveryVectors(vectors)
    expect(Object.keys(encoded)).toEqual(['20', '30'])
    const decoded = decodeDiscoveryVectors(JSON.parse(JSON.stringify(encoded)))
    expect([...decoded.keys()]).toEqual([20, 30])
    expect(decoded.get(20)!.map(value => Number(value.toFixed(6)))).toEqual([0.1, -0.25, 1])
    expect(decoded.get(30)).toEqual([0, 0.5, -1])
  })
})

describe('Discover week', () => {
  test('starts on Monday 00:00 in Asia/Shanghai', () => {
    const monday = Date.parse('2026-12-06T16:00:00Z')
    expect(discoveryWeekStart(Date.parse('2026-12-08T12:00:00Z'))).toBe(monday)
    expect(discoveryWeekStart(monday)).toBe(monday)
    expect(discoveryWeekStart(monday - 1)).toBe(Date.parse('2026-11-29T16:00:00Z'))
    expect(discoveryWeekStart(Date.parse('2026-12-13T15:59:59Z'))).toBe(monday)
  })
})

describe('Discover covers', () => {
  test('keeps http(s) pictures and drops site icons, logos and badges by file name', () => {
    expect(discoveryCover('https://www.bleepstatic.com/content/hl-images/2026/12/07/silicon-valley.jpg')).toBe('https://www.bleepstatic.com/content/hl-images/2026/12/07/silicon-valley.jpg')
    expect(discoveryCover('https://mmbiz.qpic.cn/mmbiz_jpg/abc/0?wx_fmt=jpeg')).toBe('https://mmbiz.qpic.cn/mmbiz_jpg/abc/0?wx_fmt=jpeg')
    expect(discoveryCover('https://static.gcores.com/assets/app-logo.66344e903b.png')).toBe('')
    expect(discoveryCover('https://lede-admin.nautil.us/uploads/nautilus-favicon-14.png?fm=png')).toBe('')
    expect(discoveryCover('https://github.com/a/b/raw/main/ps5/app/sce_sys/icon0.png')).toBe('')
    expect(discoveryCover('https://github.com/a/b/actions/workflows/test.yml/badge.svg')).toBe('')
    expect(discoveryCover('data:image/png;base64,AAAA')).toBe('')
    expect(discoveryCover('')).toBe('')
  })
})

describe('Discover article stream', () => {
  const candidate = (id: number, collectionId: number, days: number, url = `https://example.com/${id}`, vector?: number[]) => ({
    id,
    url,
    collectionId,
    publishedAt: ago(days),
    vector
  })

  test('orders by publication time with at most two articles per Collection', () => {
    const items = [candidate(1, 10, 0), candidate(2, 10, 1), candidate(3, 10, 2), candidate(4, 20, 3)]
    expect(rankDiscoveryArticles(items, now, null).map(item => item.candidate.id)).toEqual([1, 2, 4])
  })

  test('drops a URL that differs only by tracking parameters or a fragment', () => {
    const items = [
      candidate(1, 10, 0, 'https://example.com/a?utm_source=x#top'),
      candidate(2, 20, 1, 'https://example.com/a?fbclid=1'),
      candidate(3, 30, 2, 'https://example.com/#/route')
    ]
    expect(rankDiscoveryArticles(items, now, null).map(item => item.candidate.id)).toEqual([1, 3])
    expect(articleIdentity('https://example.com/#!/a')).toBe('https://example.com/#!/a')
  })

  test('limits the stream to 24 articles', () => {
    const items = Array.from({ length: 40 }, (_, index) => candidate(index, index, index / 10))
    expect(rankDiscoveryArticles(items, now, null)).toHaveLength(24)
  })

  test('ranks relevant articles first for a personalized reader and labels strong matches', () => {
    const items = [candidate(1, 10, 0, undefined, [1, 0]), candidate(2, 20, 6, undefined, [0, 1]), candidate(3, 30, 1, undefined, [0.6, 0.8])]
    const ranked = rankDiscoveryArticles(items, now, [0, 1])
    expect(ranked.map(item => item.candidate.id)).toEqual([2, 3, 1])
    expect(ranked.map(item => item.interest)).toEqual([true, true, false])
  })
})
