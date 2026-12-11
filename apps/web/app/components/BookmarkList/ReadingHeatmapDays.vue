<template>
  <div v-if="error" class="heatmap-feedback">
    <p role="status">{{ t('component.reading_heatmap.error') }}</p>
    <button class="heatmap-text-action" type="button" @click="emit('retry')">
      {{ t('component.reading_heatmap.retry') }}
    </button>
  </div>
  <template v-else>
    <div class="heatmap-weeks" aria-hidden="true">
      <span v-for="weekday in weekdays" :key="weekday">{{ weekday }}</span>
    </div>
    <div
      class="heatmap-days"
      :aria-busy="isLoading || undefined"
      :aria-label="isLoading ? t('component.reading_heatmap.loading') : undefined"
      :role="isLoading ? 'status' : undefined"
      @pointerenter="startHover"
      @pointerleave="cancelHover"
      @pointercancel="cancelHover"
    >
      <span v-for="blank in leading" :key="`blank-${blank}`" aria-hidden="true"></span>
      <template v-for="(count, index) in counts" :key="index">
        <span v-if="isLoading" class="heatmap-cell" aria-hidden="true"></span>
        <button
          v-else
          class="heatmap-cell"
          type="button"
          :data-level="level(count)"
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
  <div v-if="(selected !== null && !isLoading && !error) || $slots.action" class="heatmap-summary">
    <Transition name="heatmap-readout" appear>
      <p v-if="selected !== null && !isLoading && !error" class="heatmap-selection" role="status">
        {{ dayLabel(selected, counts[selected - 1]!) }}
      </p>
    </Transition>
    <slot name="action" />
  </div>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { useReadingHeatmapMonth } from '~/composables/bookmark/useReadingHeatmap'

const props = defineProps<{
  year: number
  month: number
  today: Date
  hoverEnabled: boolean
}>()
const emit = defineEmits<{ select: []; hover: []; retry: [] }>()
const { t, locale } = useI18n()
const { counts, isLoading, error } = useReadingHeatmapMonth(props.year, props.month)
const selected = ref<number | null>(null)
const leading = (new Date(props.year, props.month, 1).getDay() + 6) % 7
const weekdays = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, {
    weekday: locale.value === 'zh' ? 'narrow' : 'short',
    timeZone: 'UTC'
  })
  return Array.from({ length: 7 }, (_, index) => format.format(Date.UTC(2024, 0, index + 1)))
})

const level = (count: number) => (count === 0 ? 0 : count < 2 ? 1 : count < 4 ? 2 : count < 7 ? 3 : 4)
const dayDate = (day: number) => new Date(props.year, props.month, day)
const isToday = (day: number) => dayDate(day).getTime() === props.today.getTime()
const isFuture = (day: number) => dayDate(day) > props.today
const dayLabel = (day: number, count: number) => {
  const date = new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric'
  }).format(dayDate(day))
  return t('component.reading_heatmap.day_count', { date, count })
}
const selectDay = (day: number) => {
  selected.value = day
  emit('select')
}

let hoverTimer: ReturnType<typeof setTimeout> | undefined
const cancelHover = () => {
  clearTimeout(hoverTimer)
  hoverTimer = undefined
}
const startHover = (event: PointerEvent) => {
  if (event.pointerType !== 'mouse' || isLoading.value || !props.hoverEnabled || document.hidden) return
  hoverTimer = setTimeout(() => {
    hoverTimer = undefined
    if (!isLoading.value && props.hoverEnabled && !document.hidden) emit('hover')
  }, 300)
}
watch(
  () => props.hoverEnabled && !error.value,
  enabled => {
    if (!enabled) cancelHover()
  }
)
useEventListener(document, 'visibilitychange', cancelHover)
onScopeDispose(cancelHover)
</script>

<style scoped>
.heatmap-weeks,
.heatmap-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.heatmap-weeks {
  margin-block-end: 4px;
  color: var(--slax-text-muted);
  text-align: center;
  font-size: var(--slax-fs-tag);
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

.heatmap-selection {
  margin: 0;
  font-size: var(--slax-fs-tag);
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
</style>
