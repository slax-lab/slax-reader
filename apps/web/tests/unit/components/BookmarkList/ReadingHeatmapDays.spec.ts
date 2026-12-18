import { ref } from 'vue'

import ReadingHeatmapDays from '~~/app/components/BookmarkList/ReadingHeatmapDays.vue'

import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { createTestI18n, mountWithApp } from '~~/tests/setup/mount'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const month = { counts: ref<number[]>([]), isLoading: ref(false), error: ref(false) }
const i18n = vi.hoisted(() => ({ locale: 'en' as 'en' | 'zh' }))
vi.mock('~/composables/bookmark/useReadingHeatmap', () => ({ useReadingHeatmapMonth: () => month }))
mockNuxtImport('useI18n', () => () => createTestI18n(i18n.locale).global)

const today = new Date(2026, 11, 17)
const daysIn = (count: number, values: Record<number, number> = {}) => Array.from({ length: count }, (_, index) => values[index + 1] ?? 0)
const mountDays = (props: { year: number; month: number }, locale: 'en' | 'zh' = 'en') => {
  i18n.locale = locale
  return mountWithApp(ReadingHeatmapDays, { props: { ...props, today } })
}

describe('ReadingHeatmapDays subtitle', () => {
  beforeEach(() => {
    month.counts.value = daysIn(31, { 2: 1, 6: 1, 13: 2 })
  })

  it('states the month total in a sentence', () => {
    expect(mountDays({ year: 2026, month: 11 }).get('.heatmap-subtitle').text()).toBe('4 finished')
    expect(mountDays({ year: 2026, month: 11 }, 'zh').get('.heatmap-subtitle').text()).toBe('读完 4 篇')
  })

  it('encourages the first archive only in an empty current month', () => {
    month.counts.value = daysIn(31)
    expect(mountDays({ year: 2026, month: 11 }).get('.heatmap-subtitle').text()).toBe('Finish one and today lights up')
    month.counts.value = daysIn(30)
    expect(mountDays({ year: 2026, month: 10 }).get('.heatmap-subtitle').text()).toBe('0 finished')
  })

  it('shows the selected day and clears it on a second selection', async () => {
    const wrapper = mountDays({ year: 2026, month: 11 }, 'zh')
    const day = wrapper.findAll('.heatmap-cell')[12]!
    await day.trigger('click')
    expect(wrapper.get('.heatmap-subtitle').text()).toBe('13 日读完 2 篇')
    expect(day.attributes('aria-pressed')).toBe('true')
    await day.trigger('click')
    expect(wrapper.get('.heatmap-subtitle').text()).toBe('读完 4 篇')
    expect(wrapper.emitted('select')).toHaveLength(2)
  })

  it('states a zero day as a sentence', async () => {
    const wrapper = mountDays({ year: 2026, month: 11 })
    await wrapper.findAll('.heatmap-cell')[4]!.trigger('click')
    expect(wrapper.get('.heatmap-subtitle').text()).toBe('0 finished on Dec 5')
  })

  it('uses single-letter weekdays and no count line under the grid', () => {
    const wrapper = mountDays({ year: 2026, month: 11 })
    expect(wrapper.findAll('.heatmap-weeks span').map(item => item.text())).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S'])
    expect(wrapper.find('.heatmap-summary').exists()).toBe(false)
  })
})