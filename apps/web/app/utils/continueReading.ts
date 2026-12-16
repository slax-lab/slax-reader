import { toUtcDate } from '@/utils/date'

// Partially read own bookmarks qualify when progress is above MIN and below MAX and they were read within WINDOW.
export const CONTINUE_READING_LIMIT = 3
export const CONTINUE_READING_MAX_PERCENT = 0.95
export const CONTINUE_READING_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

export interface ContinueReadingRow {
  id: string
  alias_title: string | null
  m_title: string | null
  m_host_url: string | null
  m_site_name: string | null
  percent: number | null
  read_at: string | null
  dismissed_at: string | null
}

export interface ContinueReadingItem {
  id: string
  title: string
  site: string
  /** 0–100, rounded. */
  percent: number
  readAt: Date
}

const siteOf = (r: ContinueReadingRow) => {
  const name = r.m_site_name?.trim()
  if (name) return name
  const host = r.m_host_url?.trim() ?? ''
  try {
    return host ? new URL(host).hostname.replace(/^www\./, '') : ''
  } catch {
    return host
  }
}

/** Applies the qualification rules to joined reading-state rows (already limited to non-archived, non-trashed own bookmarks). */
export function selectContinueReading(rows: ContinueReadingRow[], now: number = Date.now(), limit: number = CONTINUE_READING_LIMIT): ContinueReadingItem[] {
  return rows
    .filter(r => !r.dismissed_at && typeof r.percent === 'number' && r.percent > 0 && r.percent < CONTINUE_READING_MAX_PERCENT && !!r.read_at)
    .map(r => ({ r, readAt: toUtcDate(r.read_at) }))
    .filter(({ readAt }) => !Number.isNaN(readAt.getTime()) && now - readAt.getTime() <= CONTINUE_READING_WINDOW_MS)
    .sort((a, b) => b.readAt.getTime() - a.readAt.getTime())
    .slice(0, limit)
    .map(({ r, readAt }) => ({
      id: r.id,
      title: r.alias_title?.trim() || r.m_title?.trim() || '',
      site: siteOf(r),
      percent: Math.max(1, Math.min(99, Math.round((r.percent as number) * 100))),
      readAt
    }))
}
