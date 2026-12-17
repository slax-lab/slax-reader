<template>
  <div class="snapshot-translation-bar" @pointerenter="onPointerEnter" @pointerleave="onPointerLeave" @focusout="onFocusOut" @keydown.esc="onEscape">
    <button
      ref="trigger"
      type="button"
      class="translation-trigger"
      :class="{ 'is-loading': waiting, 'is-locked': locked }"
      :title="triggerLabel"
      :aria-label="triggerLabel"
      :aria-haspopup="locked ? 'dialog' : undefined"
      :aria-expanded="canOpen ? isOpen : undefined"
      :aria-controls="isOpen ? panelId : undefined"
      :aria-busy="waiting || undefined"
      :disabled="waiting"
      @click.stop="activate"
    >
      <SnapshotTranslationIcon class="translation-trigger-icon" name="ai" />
    </button>
    <span v-if="!locked" class="sr-only" role="status">{{ message ? t(message) : '' }}</span>
    <Transition name="translation-popover">
      <div v-if="isOpen && canOpen" class="translation-popover-wrap">
        <div :id="panelId" v-on-click-outside="[close, { ignore: [trigger] }]" class="translation-popover">
          <div v-if="ready" class="translation-modes" role="group" :aria-label="t('snapshot_translation.display_mode')">
            <button
              v-for="option in modes"
              :key="option.mode"
              type="button"
              class="translation-item translation-mode"
              :aria-pressed="mode === option.mode"
              @click="chooseMode(option.mode)"
            >
              <SnapshotTranslationIcon class="translation-mode-icon" :name="option.mode" />
              <span>{{ t(option.label) }}</span>
            </button>
          </div>
          <p v-if="message" class="translation-status">{{ t(message) }}</p>
          <button v-if="resumeMode && mode === 'original' && ready" class="translation-item translation-recovery" type="button" @click="run('resume')">
            {{ t(resumeMode === 'bilingual' ? 'snapshot_translation.resume_bilingual' : 'snapshot_translation.resume_translation') }}
          </button>
          <button v-if="retryable" class="translation-item translation-recovery" type="button" @click="run('start')">{{ t('snapshot_translation.retry') }}</button>
          <button v-if="status === 'stale'" class="translation-item translation-recovery" type="button" @click="run('refresh')">{{ t('snapshot_translation.refresh') }}</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import SnapshotTranslationIcon from './SnapshotTranslationIcon.vue'

import type { BookmarkTranslationEvent } from '@slax-reader/contracts/bookmark-translation'
import { vOnClickOutside } from '@vueuse/components'
import type { BookmarkTranslationMode } from '~/composables/bookmark/useBookmarkTranslation'
import { useExclusivePopover } from '~/composables/useExclusivePopover'

const props = defineProps<{
  locked: boolean
  status: 'idle' | 'loading' | Extract<BookmarkTranslationEvent, { type: 'done' }>['status']
  ready: boolean
  mode: BookmarkTranslationMode
  resumeMode?: Exclude<BookmarkTranslationMode, 'original'>
  hasUnmatchedUnits: boolean
  completion?: Extract<BookmarkTranslationEvent, { type: 'done' }>
}>()
const emit = defineEmits<{ start: []; show: [mode: BookmarkTranslationMode]; resume: []; refresh: []; upgrade: [] }>()
const modes = [
  { mode: 'original', label: 'snapshot_translation.original' },
  { mode: 'bilingual', label: 'snapshot_translation.bilingual' },
  { mode: 'translation', label: 'snapshot_translation.translated' }
] as const
const { t } = useI18n()
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const panelId = useId()
const { isOpen, open, toggle, close } = useExclusivePopover()
const retryable = computed(() => props.completion?.retryable !== false && ['partial', 'failed', 'busy'].includes(props.status))
const waiting = computed(() => !props.locked && props.status === 'loading' && !props.ready)
const canOpen = computed(() => !props.locked && (props.ready || (props.status !== 'idle' && !waiting.value)))
const triggerLabel = computed(() => t(
  props.locked ? 'snapshot_translation.pro_required' :
    waiting.value ? 'snapshot_translation.loading' :
    canOpen.value ? 'snapshot_translation.display_mode' : 'snapshot_translation.action'
))
const message = computed(() => {
  if (props.status === 'loading') return props.ready ? 'snapshot_translation.continuing' : 'snapshot_translation.loading'
  if (props.completion?.reason === 'same_language') return 'snapshot_translation.same_language'
  if (props.status === 'complete') return props.hasUnmatchedUnits ? (props.ready ? 'snapshot_translation.partial' : 'snapshot_translation.unavailable') : ''
  if (props.completion?.reason === 'article_limit') return 'snapshot_translation.article_limit'
  if (props.status === 'unavailable' && props.completion?.reason === 'unsupported_prose') return 'snapshot_translation.unsupported_prose'
  return props.status === 'idle' ? '' : `snapshot_translation.${props.status}`
})

watch(canOpen, available => { if (!available) close() })
watch(() => props.completion?.reason, reason => {
  if (reason === 'same_language' && canOpen.value) open()
}, { flush: 'post' })
onBeforeUnmount(close)

function activate(event: MouseEvent) {
  if (props.locked) emit('upgrade')
  else if (canOpen.value) {
    if (event instanceof PointerEvent && event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) open()
    else toggle()
  } else if (!waiting.value) emit('start')
}

function onPointerEnter(event: PointerEvent) {
  if (canOpen.value && event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) open()
}

function onPointerLeave(event: PointerEvent) {
  if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) close()
}

function onFocusOut(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !(event.currentTarget as HTMLElement).contains(event.relatedTarget)) close()
}

function onEscape() {
  if (!isOpen.value) return
  close()
  trigger.value?.focus()
}

function chooseMode(mode: BookmarkTranslationMode) {
  close()
  trigger.value?.focus({ preventScroll: true })
  emit('show', mode)
}

function run(action: 'resume' | 'start' | 'refresh') {
  close()
  if (action === 'resume') emit('resume')
  else if (action === 'refresh') emit('refresh')
  else emit('start')
}
</script>

<style scoped>
.snapshot-translation-bar {
  position: relative;
  flex: none;
}
.translation-trigger {
  position: relative;
  display: grid;
  place-items: center;
  inline-size: 34px;
  block-size: 34px;
  border: 0;
  padding: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--slax-text-light);
  cursor: pointer;
  transition: background-color var(--slax-dur-fast), color var(--slax-dur-fast);
}
.translation-trigger:is(:hover, [aria-expanded='true']):not(:disabled) {
  background: var(--slax-accent-bg);
  color: var(--slax-text);
}
.translation-trigger.is-locked { color: var(--slax-accent); }
.translation-trigger-icon { inline-size: 17px; block-size: 17px; }
.translation-trigger:focus-visible,
.translation-item:focus-visible {
  outline: 2px solid var(--slax-accent);
  outline-offset: -2px;
}
.translation-trigger:disabled { cursor: progress; }
.translation-trigger.is-loading::after {
  content: '';
  position: absolute;
  inset: 3px;
  border: 2.5px solid transparent;
  border-block-start-color: var(--slax-accent);
  border-inline-end-color: var(--slax-accent);
  border-radius: 50%;
  animation: translation-spin 0.9s linear infinite;
}
@keyframes translation-spin { to { transform: rotate(360deg); } }

.translation-popover-wrap {
  position: absolute;
  z-index: 200;
  inset-block-start: 100%;
  inset-inline-end: 0;
  padding-block-start: 8px;
  min-inline-size: 192px;
  inline-size: max-content;
  max-inline-size: 200px;
}
.translation-popover {
  padding: 6px;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius);
  background: var(--slax-surface-solid);
  box-shadow: var(--slax-shadow-warm);
}
.translation-item {
  display: flex;
  align-items: center;
  gap: 8px;
  inline-size: 100%;
  padding: 9px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--slax-text-muted);
  font: 13px/1.35 var(--slax-font-sans);
  text-align: start;
  cursor: pointer;
}
.translation-item:is(:hover, [aria-pressed='true']) {
  background: var(--slax-accent-bg);
  color: var(--slax-text);
}
.translation-mode-icon { inline-size: 15px; block-size: 15px; opacity: .75; flex: none; }
.translation-item[aria-pressed='true'] .translation-mode-icon { color: var(--slax-accent); }
.translation-status {
  margin: 0;
  padding: 7px 12px;
  color: var(--slax-text-muted);
  font: var(--slax-fs-aux)/1.4 var(--slax-font-sans);
}
.translation-modes + .translation-status { border-block-start: 1px solid var(--slax-border); }
.translation-recovery { color: var(--slax-accent); }
.translation-popover-enter-active,
.translation-popover-leave-active { transition: opacity var(--slax-dur-fast), transform var(--slax-dur-fast); }
.translation-popover-enter-from,
.translation-popover-leave-to { opacity: 0; transform: translateY(-4px); }
.translation-popover-leave-active { pointer-events: none; }
@media (max-width: 768px) { .translation-item { min-block-size: 44px; } }
@media (prefers-reduced-motion: reduce) {
  .translation-trigger, .translation-popover-enter-active, .translation-popover-leave-active { transition: none; }
  .translation-trigger.is-loading::after { animation: none; }
}
:global([data-slax-theme='eink'] .translation-popover) { box-shadow: none; }
:global([data-slax-theme='eink'] :is(.translation-trigger, .translation-popover-enter-active, .translation-popover-leave-active)) { transition: none; }
:global([data-slax-theme='eink'] .translation-trigger.is-loading::after) { animation: none; }
</style>
