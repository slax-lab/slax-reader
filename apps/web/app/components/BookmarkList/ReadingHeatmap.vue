<template>
  <section v-if="available" class="reading-heatmap" :aria-label="t('component.reading_heatmap.title')">
    <div class="heatmap-body">
      <div ref="toolbar" class="heatmap-toolbar" @focusout="onToolbarFocusOut" @keydown.esc="onPickerEscape">
        <button
          ref="pickerTrigger"
          class="heatmap-period"
          type="button"
          :aria-expanded="pickerOpen"
          :aria-controls="pickerOpen ? pickerId : undefined"
          @click="togglePicker"
        >
          <span class="heatmap-period-label">{{ monthTitle }}</span>
        </button>
        <button class="heatmap-close" type="button" @click="close">{{ t('component.reading_heatmap.close') }}</button>
        <Transition name="heatmap-popover">
          <div v-if="pickerOpen" :id="pickerId" class="heatmap-picker" :aria-label="t('component.reading_heatmap.choose_month')" role="group">
            <div class="heatmap-year-navigation">
              <span class="heatmap-picker-year" aria-live="polite">{{ pickerYear }}</span>
              <button class="heatmap-step" type="button" :aria-label="t('component.reading_heatmap.previous_year')" @click="moveYear(-1)">
                <span class="heatmap-chevron left" aria-hidden="true"></span>
              </button>
              <button
                class="heatmap-step"
                type="button"
                :aria-label="t('component.reading_heatmap.next_year')"
                :disabled="pickerYear >= today.getFullYear()"
                @click="moveYear(1)"
              >
                <span class="heatmap-chevron right" aria-hidden="true"></span>
              </button>
            </div>
            <div v-if="yearFailed" class="heatmap-feedback">
              <p role="status">{{ t('component.reading_heatmap.error') }}</p>
              <button class="heatmap-text-action" type="button" @click="retryYear">{{ t('component.reading_heatmap.retry') }}</button>
            </div>
            <p v-else-if="!yearCounts" class="heatmap-message" role="status">
              {{ t('component.reading_heatmap.loading') }}
            </p>
            <div v-else class="heatmap-months">
              <button
                v-for="(count, month) in yearCounts"
                :key="month"
                class="heatmap-cell heatmap-month"
                type="button"
                :aria-label="t('component.reading_heatmap.month_count', { month: monthLabels[month], count })"
                :aria-pressed="pickerYear === selected.getFullYear() && month === selected.getMonth()"
                :aria-current="pickerYear === today.getFullYear() && month === today.getMonth() ? 'date' : undefined"
                :disabled="isFutureMonth(month)"
                @click="pickMonth(month)"
              >
                <span>{{ monthNames[month] }}</span>
                <span v-if="!isFutureMonth(month)" class="heatmap-month-count">{{ t('component.reading_heatmap.picker_count', { count }) }}</span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
      <Transition name="heatmap-calendar">
        <div :key="`${selected.getFullYear()}-${selected.getMonth()}-${monthAttempt}`">
          <ReadingHeatmapDays
            :year="selected.getFullYear()"
            :month="selected.getMonth()"
            :today="today"
            @select="trackClick('day_cell')"
            @retry="retryMonth"
          >
            <template v-if="!currentMonth" #action>
              <button class="heatmap-text-action" type="button" @click="goToCurrentMonth">{{ t('component.reading_heatmap.current_month') }}</button>
            </template>
          </ReadingHeatmapDays>
        </div>
      </Transition>
    </div>
  </section>
</template>
<script setup lang="ts">
import ReadingHeatmapDays from '~/components/BookmarkList/ReadingHeatmapDays.vue'

import { eventLog } from '~/utils/analytics'

import { onClickOutside, useEventListener } from '@vueuse/core'
import { useReadingHeatmapAvailability, useReadingHeatmapYear } from '~/composables/bookmark/useReadingHeatmap'

const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()
const available = useReadingHeatmapAvailability()
const readYear = useReadingHeatmapYear()
const localToday = () => {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}
const today = shallowRef(localToday())
const thisMonth = computed(() => new Date(today.value.getFullYear(), today.value.getMonth(), 1))
const selected = ref(thisMonth.value)
const currentMonth = computed(() => selected.value.getTime() === thisMonth.value.getTime())
const pickerOpen = ref(false)
const pickerYear = ref(today.value.getFullYear())
const yearCounts = shallowRef<number[]>()
const yearFailed = ref(false)
const yearAttempt = ref(0)
const monthAttempt = ref(0)
const pickerId = useId()
const toolbar = ref<HTMLElement>()
const pickerTrigger = ref<HTMLButtonElement>()

let midnightTimer: ReturnType<typeof setTimeout>
const updateToday = () => {
  clearTimeout(midnightTimer)
  const date = localToday()
  if (date.getTime() !== today.value.getTime()) {
    const wasCurrentMonth = currentMonth.value
    today.value = date
    if (wasCurrentMonth) selected.value = thisMonth.value
  }
  const nextMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
  midnightTimer = setTimeout(updateToday, nextMidnight.getTime() - Date.now())
}
onMounted(updateToday)
useEventListener(document, 'visibilitychange', () => {
  if (!document.hidden) updateToday()
})
onScopeDispose(() => clearTimeout(midnightTimer))

const monthTitle = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    month: 'long',
    year: 'numeric'
  }).format(selected.value)
)
const monthNames = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    timeZone: 'UTC'
  })
  return Array.from({ length: 12 }, (_, month) => format.format(Date.UTC(2024, month, 1)))
})
const monthLabels = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' })
  return Array.from({ length: 12 }, (_, month) => format.format(Date.UTC(2024, month, 1)))
})
const isFutureMonth = (month: number) => pickerYear.value === today.value.getFullYear() && month > today.value.getMonth()

const trackClick = (control: string) => {
  eventLog({
    event_name: 'element_clicked',
    properties: {
      screen_name: 'bookmarks',
      element_id: `reading_heatmap_${control}`
    }
  })
}

const closePicker = (restoreFocus = false) => {
  if (!pickerOpen.value) return
  pickerOpen.value = false
  if (restoreFocus) pickerTrigger.value?.focus()
}
onClickOutside(toolbar, () => closePicker())

const onToolbarFocusOut = (event: FocusEvent) => {
  if (event.relatedTarget instanceof Node && !toolbar.value?.contains(event.relatedTarget)) closePicker()
}

const onPickerEscape = (event: KeyboardEvent) => {
  if (!pickerOpen.value) return
  event.stopPropagation()
  closePicker(true)
}

const close = () => {
  closePicker()
  trackClick('hide_button')
  emit('close')
}

const goToCurrentMonth = () => {
  closePicker()
  selected.value = thisMonth.value
  trackClick('current_month_button')
  pickerTrigger.value?.focus()
}

const togglePicker = () => {
  if (pickerOpen.value) {
    closePicker()
    return
  }
  pickerYear.value = selected.value.getFullYear()
  pickerOpen.value = true
  trackClick('month_picker_button')
}

const moveYear = (step: number) => {
  pickerYear.value += step
  trackClick(step < 0 ? 'previous_year_button' : 'next_year_button')
}

const pickMonth = (month: number) => {
  selected.value = new Date(pickerYear.value, month, 1)
  closePicker(true)
  trackClick('month_option')
}

const retryMonth = () => {
  monthAttempt.value++
  trackClick('retry_button')
}

const retryYear = () => {
  yearAttempt.value++
  trackClick('retry_button')
}

watch(available, ready => {
  if (!ready) closePicker()
})

watch([pickerOpen, pickerYear, yearAttempt], async ([open, year], _, onCleanup) => {
  if (!open) return
  let current = true
  onCleanup(() => {
    current = false
  })
  yearCounts.value = undefined
  yearFailed.value = false
  try {
    const counts = await readYear(year)
    if (current) yearCounts.value = counts
  } catch {
    if (current) yearFailed.value = true
  }
})
</script>

<style scoped>
.reading-heatmap {
  --slax-heatmap-gutter: 16px;
  margin: 0 var(--slax-heatmap-gutter) 24px;
  border-radius: var(--slax-radius-sm);
  outline: 1px solid var(--slax-border);
  outline-offset: -1px;
  background-color: var(--slax-surface-solid);
  color: var(--slax-text);
  font-size: var(--slax-fs-aux);
}

.reading-heatmap :deep(button) {
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.reading-heatmap :deep(button:focus-visible) {
  position: relative;
  z-index: 1;
  outline: 2px solid var(--slax-accent);
  outline-offset: 1px;
}

.reading-heatmap :deep(button:disabled) {
  color: var(--slax-text-light);
  cursor: default;
}

.reading-heatmap :is(.heatmap-step, .heatmap-period, .heatmap-close) {
  border-radius: var(--slax-radius-sm);
}

.reading-heatmap :is(.heatmap-step, .heatmap-period, .heatmap-close):not(:disabled):hover,
.reading-heatmap .heatmap-period[aria-expanded='true'] {
  background: var(--slax-accent-bg);
  color: var(--slax-text);
}

.heatmap-year-navigation {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(2, 28px);
  align-items: center;
  gap: 2px;
  min-height: 32px;
}

.heatmap-step,
.heatmap-period {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 0;
}

.reading-heatmap .heatmap-step:not(:disabled) {
  color: var(--slax-text-muted);
}

.heatmap-period {
  flex: 1 1 auto;
  justify-content: flex-start;
  min-width: 0;
  max-width: max-content;
  padding: 0 6px;
}

.reading-heatmap .heatmap-close {
  flex: none;
  min-height: 24px;
  margin-inline-start: auto;
  padding: 3px 6px;
  color: var(--slax-text-light);
  font-size: var(--slax-fs-tag);
  opacity: 0;
}

/* Keep the close control out of sight until the reader engages with the calendar; it keeps its space so the header does not shift. */
.reading-heatmap:is(:hover, :focus-within) .heatmap-close {
  opacity: 1;
}

@media (hover: none) {
  .reading-heatmap .heatmap-close {
    opacity: 1;
  }
}

.heatmap-period-label {
  color: var(--slax-text);
  overflow: hidden;
  font-size: var(--slax-fs-body);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.heatmap-chevron {
  display: inline-block;
  flex: none;
  width: 6px;
  height: 6px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
}

.heatmap-chevron.left { transform: translateX(1px) rotate(135deg); }
.heatmap-chevron.right { transform: translateX(-1px) rotate(-45deg); }

.heatmap-toolbar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
}

.heatmap-picker {
  position: absolute;
  z-index: 2;
  inset: calc(100% + 4px) 0 auto;
  padding: 8px;
  background: var(--slax-surface-solid);
  border: 1px solid var(--slax-border-strong);
  border-radius: var(--slax-radius-sm);
  box-shadow: var(--slax-shadow-warm);
}

.heatmap-picker-year {
  padding-inline-start: 4px;
  font-size: var(--slax-fs-meta);
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.heatmap-months {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  margin-block-start: 4px;
}

.heatmap-months button {
  display: grid;
  justify-items: center;
  gap: 1px;
  min-height: 40px;
  padding: 4px 2px;
}

.heatmap-month-count {
  color: var(--slax-text-muted);
  font-size: var(--slax-fs-tag);
}

.reading-heatmap :deep(.heatmap-cell) {
  box-sizing: border-box;
  border-radius: calc(var(--slax-radius-sm) * 0.6);
  outline: 1px solid transparent;
  outline-offset: 1px;
  background: transparent;
  color: var(--slax-text);
  font-variant-numeric: tabular-nums;
}

.reading-heatmap :deep(.heatmap-cell[data-level='0']) { color: var(--slax-text-light); }
.reading-heatmap :deep(.heatmap-cell[data-level='0'][aria-current='date']) {
  box-shadow: inset 0 0 0 1.5px var(--slax-accent);
  color: var(--slax-accent);
}
.reading-heatmap :deep(.heatmap-cell[data-level='1']) { background: var(--slax-heatmap-fill-1); }
.reading-heatmap :deep(.heatmap-cell[data-level='2']) { background: var(--slax-heatmap-fill-2); }
.reading-heatmap :deep(.heatmap-cell[data-level='3']) { background: var(--slax-heatmap-fill-3); }
.reading-heatmap :deep(.heatmap-cell[data-level='4']) { background: var(--slax-heatmap-fill-4); }

.reading-heatmap :deep(.heatmap-cell[aria-pressed='false']:not(:disabled, :focus-visible):hover) {
  outline-color: color-mix(in srgb, var(--slax-accent-soft) 28%, transparent);
}

.reading-heatmap :deep(.heatmap-cell[aria-pressed='true']:not(:focus-visible)) {
  outline-color: color-mix(in srgb, var(--slax-accent-soft) 62%, transparent);
}

.reading-heatmap :deep(.heatmap-cell:disabled) {
  background: transparent;
  color: var(--slax-text-light);
}

.reading-heatmap :deep(.heatmap-text-action) {
  min-height: 28px;
  padding: 0 4px;
  border-radius: calc(var(--slax-radius-sm) * 0.6);
  color: var(--slax-text);
  font-size: var(--slax-fs-tag);
  white-space: nowrap;
}

.reading-heatmap :deep(.heatmap-text-action:hover) {
  background: var(--slax-accent-bg);
}

.reading-heatmap :deep(.heatmap-message) {
  margin: 8px 0 0;
  color: var(--slax-text-muted);
  line-height: 1.5;
}

.reading-heatmap :deep(.heatmap-feedback) {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 4px;
  min-height: 72px;
  text-align: center;
  color: var(--slax-text-muted);
}

.reading-heatmap :deep(.heatmap-feedback p) {
  margin: 0;
}

.heatmap-body {
  padding: 10px 8px 12px;
}

.heatmap-calendar-leave-active {
  display: none;
}
</style>

<style>
.reading-heatmap {
  --slax-heatmap-fill-accent: var(--slax-accent);
  --slax-heatmap-fill-1: color-mix(in srgb, var(--slax-surface-solid), var(--slax-heatmap-fill-accent) 18%);
  --slax-heatmap-fill-2: color-mix(in srgb, var(--slax-surface-solid), var(--slax-heatmap-fill-accent) 33%);
  --slax-heatmap-fill-3: color-mix(in srgb, var(--slax-surface-solid), var(--slax-heatmap-fill-accent) 50%);
  --slax-heatmap-fill-4: color-mix(in srgb, var(--slax-surface-solid), var(--slax-heatmap-fill-accent) 68%);
}

html:is([data-slax-theme='dark'], [data-slax-theme='eink']) .reading-heatmap {
  --slax-heatmap-fill-accent: color-mix(in srgb, var(--slax-surface-solid), var(--slax-accent) 75%);
}

/* The document theme selector must stay outside Vue's scoped compilation. */
@media (prefers-reduced-motion: no-preference) {
  html:not([data-slax-theme='eink']) .reading-heatmap:is(.heatmap-visibility-enter-active, .heatmap-visibility-leave-active) {
    overflow: hidden;
    transition:
      opacity var(--slax-dur-normal) ease-in-out,
      transform var(--slax-dur-normal) ease-in-out;
  }

  html:not([data-slax-theme='eink']) .reading-heatmap:is(.heatmap-visibility-enter-active, .heatmap-visibility-leave-active) > * {
    min-width: calc(var(--slax-sidebar-w) - 2 * var(--slax-heatmap-gutter));
  }

  html:not([data-slax-theme='eink']) .reading-heatmap:is(.heatmap-visibility-enter-from, .heatmap-visibility-leave-to) {
    opacity: 0;
    transform: translateY(-10px);
  }

  html:not([data-slax-theme='eink']) .reading-heatmap :is(.heatmap-popover-enter-active, .heatmap-popover-leave-active) {
    transition:
      opacity var(--slax-dur-normal) ease,
      transform var(--slax-dur-normal) ease-out;
  }

  html:not([data-slax-theme='eink']) .reading-heatmap :is(.heatmap-popover-enter-from, .heatmap-popover-leave-to) {
    opacity: 0;
    transform: translateY(-6px);
  }

  html:not([data-slax-theme='eink']) .reading-heatmap .heatmap-calendar-enter-active {
    transition:
      opacity var(--slax-dur-normal) ease,
      transform var(--slax-dur-normal) ease-out;
  }

  html:not([data-slax-theme='eink']) .reading-heatmap .heatmap-calendar-enter-from {
    opacity: 0;
    transform: translateX(4px);
  }

  html:not([data-slax-theme='eink']) .reading-heatmap button {
    transition:
      background-color var(--slax-dur-fast) ease,
      outline-color var(--slax-dur-fast) ease;
  }
}

.reading-heatmap.heatmap-visibility-leave-active,
.reading-heatmap .heatmap-popover-leave-active {
  pointer-events: none;
}
</style>