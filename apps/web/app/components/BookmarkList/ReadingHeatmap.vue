<template>
  <section class="reading-heatmap" :aria-label="t('component.reading_heatmap.title')">
    <h2 class="heatmap-heading">
      <button class="heatmap-disclosure" type="button" :aria-expanded="expanded" :aria-controls="expanded ? calendarId : undefined" @click="toggle">
        <span class="heatmap-disclosure-icon" aria-hidden="true"></span>
        <span class="heatmap-disclosure-label">{{ t('component.reading_heatmap.title') }}</span>
        <span class="heatmap-chevron" :class="expanded ? 'down' : 'right'" aria-hidden="true"></span>
      </button>
    </h2>
    <Transition name="heatmap-panel">
      <div v-if="expanded" :id="calendarId" class="heatmap-panel">
        <div class="heatmap-panel-body">
          <template v-if="ready">
            <div ref="toolbar" class="heatmap-toolbar" @focusout="onToolbarFocusOut" @keydown.esc="onPickerEscape">
              <div class="heatmap-navigation">
                <button
                  ref="pickerTrigger"
                  class="heatmap-period"
                  type="button"
                  :aria-expanded="pickerOpen"
                  :aria-controls="pickerOpen ? pickerId : undefined"
                  @click="togglePicker"
                >
                  <span class="heatmap-period-label">{{ monthTitle }}</span>
                  <span class="heatmap-chevron" :class="pickerOpen ? 'up' : 'down'" aria-hidden="true"></span>
                </button>
                <button class="heatmap-step" type="button" :aria-label="t('component.reading_heatmap.previous_month')" @click="moveMonth(-1)">
                  <span class="heatmap-chevron left" aria-hidden="true"></span>
                </button>
                <button class="heatmap-step" type="button" :aria-label="t('component.reading_heatmap.next_month')" :disabled="currentMonth" @click="moveMonth(1)">
                  <span class="heatmap-chevron right" aria-hidden="true"></span>
                </button>
              </div>
              <Transition name="heatmap-popover">
                <div v-if="pickerOpen" :id="pickerId" class="heatmap-picker" :aria-label="t('component.reading_heatmap.choose_month')" role="group">
                  <div class="heatmap-navigation">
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
                      class="heatmap-cell"
                      type="button"
                      :data-level="monthLevel(count)"
                      :aria-label="
                        t('component.reading_heatmap.month_count', {
                          month: monthNames[month],
                          count
                        })
                      "
                      :aria-pressed="pickerYear === selected.getFullYear() && month === selected.getMonth()"
                      :aria-current="pickerYear === today.getFullYear() && month === today.getMonth() ? 'date' : undefined"
                      :disabled="pickerYear === today.getFullYear() && month > today.getMonth()"
                      @click="pickMonth(month)"
                    >
                      {{ monthNames[month] }}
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
                  :hover-enabled="hoverEnabled && !pickerOpen"
                  @select="trackClick('day_cell')"
                  @hover="emit('hover')"
                  @retry="retryMonth"
                >
                  <template v-if="!currentMonth" #action>
                    <button class="heatmap-text-action" type="button" @click="goToCurrentMonth">{{ t('component.reading_heatmap.current_month') }}</button>
                  </template>
                </ReadingHeatmapDays>
              </div>
            </Transition>
          </template>
          <p v-else class="heatmap-message" role="status">
            {{ t(available ? 'component.reading_heatmap.loading' : 'component.reading_heatmap.unavailable') }}
          </p>
          <p class="heatmap-note">{{ t('component.reading_heatmap.note') }}</p>
        </div>
      </div>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import ReadingHeatmapDays from '~/components/BookmarkList/ReadingHeatmapDays.vue'

import { eventLog } from '~/utils/analytics'

import { onClickOutside, useEventListener } from '@vueuse/core'
import { useReadingHeatmapYear } from '~/composables/bookmark/useReadingHeatmap'

const props = defineProps<{
  ready: boolean
  available: boolean
  hoverEnabled: boolean
}>()
const emit = defineEmits<{ hover: [] }>()
const { t, locale } = useI18n()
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
const expanded = ref(true)
const pickerOpen = ref(false)
const pickerYear = ref(today.value.getFullYear())
const yearCounts = shallowRef<number[]>()
const yearFailed = ref(false)
const yearAttempt = ref(0)
const monthAttempt = ref(0)
const calendarId = useId()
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
const monthLevel = (count: number) => (count === 0 ? 0 : count < 10 ? 1 : count < 20 ? 2 : count < 50 ? 3 : 4)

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

const toggle = () => {
  expanded.value = !expanded.value
  closePicker()
  trackClick(expanded.value ? 'expand_button' : 'collapse_button')
}

const moveMonth = (step: number) => {
  closePicker()
  selected.value = new Date(selected.value.getFullYear(), selected.value.getMonth() + step, 1)
  trackClick(step < 0 ? 'previous_month_button' : 'next_month_button')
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

watch(
  () => props.ready,
  ready => {
    if (!ready) closePicker()
  }
)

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
  --slax-heatmap-gutter: 24px;
  --slax-heatmap-disclosure-duration: 250ms;
  margin: 0 var(--slax-heatmap-gutter) 24px;
  color: var(--slax-text);
  font-size: var(--slax-fs-aux);
}

.heatmap-heading {
  margin: 0;
  font: inherit;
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

.reading-heatmap :is(.heatmap-disclosure, .heatmap-step, .heatmap-period) {
  border-radius: var(--slax-radius-sm);
}

.reading-heatmap :is(.heatmap-disclosure, .heatmap-step, .heatmap-period):not(:disabled):hover,
.reading-heatmap .heatmap-period[aria-expanded='true'] {
  background: var(--slax-accent-bg);
  color: var(--slax-text);
}

.reading-heatmap .heatmap-disclosure {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 28px;
  padding: 0 10px 0 6px;
  color: var(--slax-text-muted);
  font-weight: 500;
}

.heatmap-disclosure-icon {
  --at-apply: 'i-solar:calendar-linear';
  flex: none;
  width: 16px;
  height: 16px;
}

.heatmap-disclosure-label {
  margin-inline-end: auto;
}

.heatmap-navigation {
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
  justify-self: start;
  gap: 8px;
  max-width: 100%;
  padding: 0 7px 0 6px;
}

.heatmap-period-label {
  color: var(--slax-text);
  font-size: var(--slax-fs-body);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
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

.heatmap-chevron.down { transform: translateY(-1px) rotate(45deg); }
.heatmap-chevron.up { transform: translateY(1px) rotate(225deg); }
.heatmap-chevron.left { transform: translateX(1px) rotate(135deg); }
.heatmap-chevron.right { transform: translateX(-1px) rotate(-45deg); }

.heatmap-toolbar {
  position: relative;
  margin-block-end: 8px;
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
  min-height: 32px;
  padding: 2px;
}

.reading-heatmap :deep(.heatmap-cell) {
  box-sizing: border-box;
  border-radius: calc(var(--slax-radius-sm) * 0.6);
  outline: 1px solid transparent;
  outline-offset: 1px;
  background: var(--slax-heatmap-fill-0);
  color: var(--slax-text);
  font-variant-numeric: tabular-nums;
}

.reading-heatmap :deep(.heatmap-cell[data-level='0']) { color: var(--slax-text-muted); }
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

.heatmap-note,
.reading-heatmap :deep(.heatmap-message) {
  margin: 8px 0 0;
  color: var(--slax-text-muted);
  line-height: 1.5;
}

.heatmap-note {
  padding-inline: 6px;
  font-size: var(--slax-fs-tag);
  text-wrap: balance;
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

.heatmap-panel {
  display: grid;
  grid-template-rows: 1fr;
}

.heatmap-panel-body {
  min-height: 0;
}

.heatmap-calendar-leave-active {
  display: none;
}
</style>

<style>
.reading-heatmap {
  --slax-heatmap-fill-accent: var(--slax-accent);
  --slax-heatmap-fill-0: color-mix(in srgb, var(--slax-surface-solid), var(--slax-text-muted) 7%);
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

  html:not([data-slax-theme='eink']) .reading-heatmap :is(.heatmap-panel-enter-active, .heatmap-panel-leave-active) {
    overflow: hidden;
    transition:
      grid-template-rows var(--slax-heatmap-disclosure-duration) ease-in-out,
      opacity var(--slax-heatmap-disclosure-duration) ease-in-out;
  }

  html:not([data-slax-theme='eink']) .reading-heatmap :is(.heatmap-panel-enter-active, .heatmap-panel-leave-active) > .heatmap-panel-body {
    transition: transform var(--slax-heatmap-disclosure-duration) ease-in-out;
  }

  html:not([data-slax-theme='eink']) .reading-heatmap :is(.heatmap-panel-enter-from, .heatmap-panel-leave-to) {
    grid-template-rows: 0fr;
    opacity: 0;
  }

  html:not([data-slax-theme='eink']) .reading-heatmap :is(.heatmap-panel-enter-from, .heatmap-panel-leave-to) > .heatmap-panel-body {
    transform: translateY(-14px);
  }

  html:not([data-slax-theme='eink']) .reading-heatmap .heatmap-disclosure .heatmap-chevron {
    transition: transform var(--slax-heatmap-disclosure-duration) ease-in-out;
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

  html:not([data-slax-theme='eink']) .reading-heatmap .heatmap-readout-enter-active {
    transition:
      opacity var(--slax-dur-fast) ease,
      transform var(--slax-dur-fast) ease-out;
  }

  html:not([data-slax-theme='eink']) .reading-heatmap .heatmap-readout-enter-from {
    opacity: 0;
    transform: translateY(3px);
  }

  html:not([data-slax-theme='eink']) .reading-heatmap button {
    transition:
      background-color var(--slax-dur-fast) ease,
      outline-color var(--slax-dur-fast) ease;
  }
}

.reading-heatmap.heatmap-visibility-leave-active,
.reading-heatmap :is(.heatmap-panel-leave-active, .heatmap-popover-leave-active) {
  pointer-events: none;
}
</style>
