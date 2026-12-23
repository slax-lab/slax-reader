<template>
  <p class="heatmap-subtitle" role="status">{{ subtitle }}</p>
  <div v-if="error" class="heatmap-feedback">
    <p role="status">{{ t('component.reading_heatmap.error') }}</p>
    <button class="heatmap-text-action" type="button" @click="emit('retry')">
      {{ t('component.reading_heatmap.retry') }}
    </button>
  </div>
  <template v-else>
    <div class="heatmap-weeks" aria-hidden="true">
      <span v-for="(weekday, index) in weekdays" :key="index">{{ weekday }}</span>
    </div>
    <div
      class="heatmap-days"
      :aria-busy="isLoading || undefined"
      :aria-label="isLoading ? t('component.reading_heatmap.loading') : undefined"
      :role="isLoading ? 'status' : undefined"
    >
      <span v-for="blank in leading" :key="`blank-${blank}`" aria-hidden="true"></span>
      <template v-for="(count, index) in counts" :key="index">
        <span v-if="isLoading" class="heatmap-cell" aria-hidden="true"></span>
        <button
          v-else
          class="heatmap-cell"
          type="button"
          :data-level="Math.min(count, 4)"
          :aria-label="dayLabel(index + 1, count)"
          :aria-pressed="selected === index + 1"
          :aria-current="isToday(index + 1) ? 'date' : undefined"
          :disabled="isFuture(index + 1)"
          @click="selectDay(index + 1)"
        >
          {{ index + 1 }}
        </button>
      </template>
    </div>
  </template>
  <div v-if="$slots.action" class="heatmap-summary">
    <slot name="action" />
  </div>
</template>

<script setup lang="ts">
import { useReadingHeatmapMonth } from '~/composables/bookmark/useReadingHeatmap'

const props = defineProps<{
  year: number
  month: number
  today: Date
}>()
const emit = defineEmits<{ select: []; retry: [] }>()
const { t, locale } = useI18n()
const { counts, isLoading, error } = useReadingHeatmapMonth(props.year, props.month)
const selected = ref<number | null>(null)
const leading = (new Date(props.year, props.month, 1).getDay() + 6) % 7
const weekdays = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { weekday: 'narrow', timeZone: 'UTC' })
  return Array.from({ length: 7 }, (_, index) => format.format(Date.UTC(2024, 0, index + 1)))
})

const dayDate = (day: number) => new Date(props.year, props.month, day)
const isToday = (day: number) => dayDate(day).getTime() === props.today.getTime()
const isFuture = (day: number) => dayDate(day) > props.today
const isCurrentMonth = computed(() => props.year === props.today.getFullYear() && props.month === props.today.getMonth())
const dayFormatter = computed(() => new Intl.DateTimeFormat(locale.value, { month: 'short', day: 'numeric' }))
const dayLabel = (day: number, count: number) =>
  t('component.reading_heatmap.day_count', { date: dayFormatter.value.format(dayDate(day)), day, count })
const subtitle = computed(() => {
  if (isLoading.value || error.value) return ''
  if (selected.value !== null) return dayLabel(selected.value, counts.value[selected.value - 1]!)

  const total = counts.value.reduce((sum, count) => sum + count, 0)
  if (total === 0 && isCurrentMonth.value) return t('component.reading_heatmap.empty_month')
  return t('component.reading_heatmap.month_total', { count: total })
})
const selectDay = (day: number) => {
  selected.value = selected.value === day ? null : day
  emit('select')
}
</script>
<style scoped>
.heatmap-weeks,
.heatmap-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.heatmap-subtitle {
  min-height: 1.35em;
  margin: 2px 0 14px;
  padding-inline: 6px;
  overflow: hidden;
  color: var(--slax-text-muted);
  font-size: calc(var(--slax-fs-tag) * 0.9);
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.heatmap-weeks {
  margin-block-end: 6px;
  color: var(--slax-text-muted);
  text-align: center;
  font-size: var(--slax-fs-tag);
  font-weight: 600;
  line-height: 16px;
  white-space: nowrap;
}

.heatmap-days .heatmap-cell {
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  min-height: 24px;
  padding: 0;
  line-height: 1;
}

.heatmap-days .heatmap-cell[aria-current='date'] {
  position: relative;
}

.heatmap-days .heatmap-cell[aria-current='date']::after {
  content: '';
  position: absolute;
  bottom: 1px;
  inset-inline: 0;
  margin-inline: auto;
  width: 16px;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
  opacity: 0.5;
}

.heatmap-days[aria-busy='true'] .heatmap-cell {
  background: var(--slax-border);
}

.heatmap-summary {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  margin-block-start: 4px;
  padding-inline: 4px;
}

.heatmap-summary :slotted(button) {
  margin-inline-start: auto;
}
</style>