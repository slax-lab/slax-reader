import { CONTINUE_READING_LIMIT, type ContinueReadingRow, selectContinueReading } from '@/utils/continueReading'

import { describe, expect, it } from 'vitest'

const NOW = Date.parse('2026-12-16T12:00:00Z')
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString()
const row = (id: string, percent: number | null, readAt: string | null, extra: Partial<ContinueReadingRow> = {}): ContinueReadingRow => ({
  id,
  alias_title: '',
  m_title: `Title ${id}`,
  m_host_url: 'https://www.example.com/a',
  m_site_name: '',
  percent,
  read_at: readAt,
  dismissed_at: null,
  ...extra
})

describe('selectContinueReading', () => {
  it('keeps partially read rows within 14 days, most recent first, capped at three', () => {
    const rows = [row('a', 0.4, hoursAgo(30)), row('b', 0.1, hoursAgo(1)), row('c', 0.8, hoursAgo(5)), row('d', 0.5, hoursAgo(50)), row('e', 0.2, hoursAgo(2))]
    expect(selectContinueReading(rows, NOW).map(i => i.id)).toEqual(['b', 'e', 'c'])
    expect(CONTINUE_READING_LIMIT).toBe(3)
  })

  it('excludes finished, unstarted, missing, and stale rows', () => {
    const rows = [row('done', 0.95, hoursAgo(1)), row('zero', 0, hoursAgo(1)), row('null', null, hoursAgo(1)), row('noTime', 0.5, null), row('stale', 0.5, hoursAgo(14 * 24 + 1)), row('edge', 0.5, hoursAgo(14 * 24))]
    expect(selectContinueReading(rows, NOW).map(i => i.id)).toEqual(['edge'])
  })

  it('excludes dismissed rows; a fresh save without dismissed_at qualifies again', () => {
    expect(selectContinueReading([row('a', 0.5, hoursAgo(1), { dismissed_at: hoursAgo(1) })], NOW)).toEqual([])
    expect(selectContinueReading([row('a', 0.6, hoursAgo(0))], NOW).map(i => i.id)).toEqual(['a'])
  })

  it('prefers the custom title and site name, falling back to title and hostname', () => {
    const [custom] = selectContinueReading([row('a', 0.42, hoursAgo(1), { alias_title: 'Mine', m_site_name: 'Example' })], NOW)
    expect(custom).toMatchObject({ title: 'Mine', site: 'Example', percent: 42 })
    const [fallback] = selectContinueReading([row('b', 0.004, hoursAgo(1))], NOW)
    expect(fallback).toMatchObject({ title: 'Title b', site: 'example.com', percent: 1 })
  })

  it('parses SQLite-style UTC timestamps', () => {
    expect(selectContinueReading([row('a', 0.5, '2026-12-16 11:00:00')], NOW)).toHaveLength(1)
  })
})
