import { discoveryArticleSource, discoveryCoverColor, discoveryFrontPage, discoveryMark, discoveryUpdatedLabel, isUsableCover, matchesDiscoveryQuery } from '~~/app/utils/discovery'

import type { DiscoveryArticle, DiscoveryCollection } from '@slax-reader/contracts/collections'
import { describe, expect, it } from 'vitest'

const collection: DiscoveryCollection = {
  code: 'SlaxCountyLetters',
  name: '县城来信',
  description: 'Life outside the big cities',
  avatar: '',
  article_count: 28,
  week_count: 4,
  subscriber_count: 0,
  followed: false,
  recommended: false,
  previews: [{ bookmark_uuid: 'a', title: '一家县城早餐店的十年', site_name: '', url: 'https://example.com/a', cover: '', excerpt: '', published_at: '2026-12-06T08:00:00.000Z', added_at: '2026-12-06T08:00:00.000Z' }]
}

const t = (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key)

describe('Discover utilities', () => {
  it('matches every term against the name, description and preview titles, ignoring case', () => {
    expect(matchesDiscoveryQuery(collection, '')).toBe(true)
    expect(matchesDiscoveryQuery(collection, '县城')).toBe(true)
    expect(matchesDiscoveryQuery(collection, 'BIG cities')).toBe(true)
    expect(matchesDiscoveryQuery(collection, '早餐 十年')).toBe(true)
    expect(matchesDiscoveryQuery(collection, '早餐 机器人')).toBe(false)
  })

  it('labels the newest article by calendar day in the reader\'s time zone, and only once the page has a clock', () => {
    const local = (day: number, hour: number, minute = 30) => new Date(2026, 11, day, hour, minute).getTime()
    const now = local(7, 0, 5)
    expect(discoveryUpdatedLabel(t, new Date(now - 10 * 60_000).toISOString(), now)).toBe('page.discovery.updated_yesterday')
    expect(discoveryUpdatedLabel(t, new Date(local(7, 0)).toISOString(), now)).toBe('page.discovery.updated_today')
    expect(discoveryUpdatedLabel(t, new Date(local(1, 23)).toISOString(), now)).toBe('page.discovery.updated_days:{"days":6}')
    expect(discoveryUpdatedLabel(t, '', now)).toBe('')
    expect(discoveryUpdatedLabel(t, new Date(local(7, 0)).toISOString(), 0)).toBe('')
  })

  it('falls back to the article host when the site name is empty', () => {
    const article = { site_name: '', url: 'https://www.example.com/a' } as DiscoveryArticle
    expect(discoveryArticleSource(article)).toBe('example.com')
    expect(discoveryArticleSource({ ...article, site_name: ' Example ' })).toBe('Example')
  })

  it('gives each Collection one stable palette color and a readable mark', () => {
    expect(discoveryCoverColor('SlaxCountyLetters')).toBe(discoveryCoverColor('SlaxCountyLetters'))
    expect(discoveryCoverColor('SlaxCountyLetters')).toMatch(/^var\(--slax-discovery-cover-[0-7]\)$/)
    expect(discoveryMark('县城来信')).toBe('县')
    expect(discoveryMark('Lenny · 产品与增长')).toBe('L')
    expect(discoveryMark('uses This')).toBe('U')
  })

  it('rejects covers that failed to load, are icon-sized or are too thin to crop into a frame', () => {
    expect(isUsableCover({ naturalWidth: 1500, naturalHeight: 750 })).toBe(true)
    expect(isUsableCover({ naturalWidth: 600, naturalHeight: 1200 })).toBe(true)
    expect(isUsableCover({ naturalWidth: 0, naturalHeight: 0 })).toBe(false)
    expect(isUsableCover({ naturalWidth: 64, naturalHeight: 64 })).toBe(false)
    expect(isUsableCover({ naturalWidth: 215, naturalHeight: 120 })).toBe(false)
    expect(isUsableCover({ naturalWidth: 1456, naturalHeight: 104 })).toBe(false)
    expect(isUsableCover({ naturalWidth: 100, naturalHeight: 900 })).toBe(false)
    expect(isUsableCover({ naturalWidth: 500, naturalHeight: 300 })).toBe(true)
  })

  it('builds the front page from covered articles of different Collections', () => {
    const story = (id: string, code: string, cover = 'https://img/x.jpg') => ({ bookmark_uuid: id, title: id, site_name: '', url: '', cover, excerpt: '', published_at: '', collection_code: code })
    const articles = [story('no-cover', 'A', ''), story('lead', 'B'), story('same', 'B'), story('c', 'C'), story('d', 'D', ''), story('e', 'E'), story('f', 'F'), story('g', 'G')]
    const front = discoveryFrontPage(articles)
    expect(front.lead?.bookmark_uuid).toBe('lead')
    expect(front.secondary.map(item => item.bookmark_uuid)).toEqual(['c', 'e', 'f'])
    expect(front.rest.map(item => item.bookmark_uuid)).toEqual(['no-cover', 'same', 'd', 'g'])
    expect(discoveryFrontPage([story('only', 'A', '')]).lead?.bookmark_uuid).toBe('only')
    expect(discoveryFrontPage([]).lead).toBeUndefined()
  })

  it('gives a failed cover\'s front-page slot to the next article with a cover', () => {
    const story = (id: string, code: string) => ({ bookmark_uuid: id, title: id, site_name: '', url: '', cover: `https://img/${id}.jpg`, excerpt: '', published_at: '', collection_code: code })
    const articles = [story('icon', 'A'), story('b', 'B'), story('c', 'C'), story('logo', 'D'), story('e', 'E'), story('f', 'F')]
    const front = discoveryFrontPage(articles, new Set(['https://img/icon.jpg', 'https://img/logo.jpg']))
    expect(front.lead?.bookmark_uuid).toBe('b')
    expect(front.secondary.map(item => item.bookmark_uuid)).toEqual(['c', 'e', 'f'])
    expect(front.rest.map(item => item.bookmark_uuid)).toEqual(['icon', 'logo'])
  })
})
