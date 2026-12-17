import { computed } from 'vue'

import { toUtcDate } from '~/utils/date'

import { useQuery } from '@powersync/vue'

type ArchiveDateRow = { archived_at: string }

export const useReadingHeatmapAvailability = () => {
  const { isLoading, error } = useQuery('SELECT archived_at FROM sr_user_bookmark LIMIT 1')
  return computed(() => !isLoading.value && !error.value)
}

const archiveDatesSql = `
  SELECT archived_at FROM sr_user_bookmark
  WHERE deleted_at IS NULL AND archived_at >= ? AND archived_at < ?
`

const datePrefix = (boundary: Date, padding: number) => {
  const day = new Date(boundary)
  day.setUTCDate(day.getUTCDate() + padding)
  return day.toISOString().slice(0, 10)
}

const archiveDateParams = (start: Date, end: Date) => {
  // Synced UTC timestamps may use a space, while local writes use ISO with T.
  return [datePrefix(start, -1), datePrefix(end, 1)]
}

const countArchives = (rows: ReadonlyArray<Readonly<ArchiveDateRow>>, start: Date, end: Date, totals: number[], bucket: (date: Date) => number) => {
  for (const { archived_at: archivedAt } of rows) {
    const date = toUtcDate(archivedAt.replace(' ', 'T'))
    if (date >= start && date < end) {
      const index = bucket(date)
      totals[index] = totals[index]! + 1
    }
  }
  return totals
}

export const useReadingHeatmapMonth = (year: number, month: number) => {
  const start = new Date(year, month, 1)
  const end = new Date(year, month + 1, 1)
  const days = new Date(year, month + 1, 0).getDate()
  const { data, isLoading, error } = useQuery<ArchiveDateRow>(archiveDatesSql, archiveDateParams(start, end))
  const counts = computed<number[]>(previous => {
    const next = countArchives(data.value, start, end, Array<number>(days).fill(0), date => date.getDate() - 1)
    // PowerSync re-runs the query for any change to the bookmarks table.
    return previous && next.every((count, index) => count === previous[index]) ? previous : next
  })
  return { counts, isLoading, error }
}

export const useReadingHeatmapYear = () => {
  const { $powersync } = useNuxtApp()

  return async (year: number) => {
    const start = new Date(year, 0, 1)
    const end = new Date(year + 1, 0, 1)
    const rows = await $powersync!.getAll<ArchiveDateRow>(archiveDatesSql, archiveDateParams(start, end))
    return countArchives(rows, start, end, Array<number>(12).fill(0), date => date.getMonth())
  }
}
