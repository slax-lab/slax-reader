<template>
  <div class="snapshot-translation-bar" @pointerenter="onPointerEnter" @pointerleave="onPointerLeave" @focusout="onFocusOut" @keydown.esc="onEscape">
    <button
      ref="trigger"
      type="button"
      class="translation-trigger"
      :class="{ 'is-locked': locked, 'is-translating': mode === 'bilingual' }"
      :title="triggerLabel"
      :aria-label="triggerLabel"
      :aria-haspopup="locked ? 'dialog' : undefined"
      :aria-expanded="!locked ? isOpen : undefined"
      :aria-controls="isOpen ? panelId : undefined"
      @click.stop="activate"
    >
      <SnapshotTranslationIcon class="translation-trigger-icon" name="ai" />
    </button>
    <span v-if="!locked" class="sr-only" role="status">{{ message ? t(message) : '' }}</span>
    <Transition name="translation-popover">
      <div v-if="isOpen && !locked" class="translation-popover-wrap">
        <div :id="panelId" v-on-click-outside="[close, { ignore: [trigger] }]" class="translation-popover">
          <div class="translation-modes" role="group" :aria-label="t('snapshot_translation.target_language')">
            <button v-for="option in choices" :key="option" type="button" class="translation-item"
              :aria-pressed="mode === 'bilingual' && language === option"
              @click="run(() => emit('choose', option))">
              <SnapshotTranslationIcon class="translation-mode-icon" name="bilingual" />
              <span>{{ option === 'en' ? 'English' : '简体中文' }}</span>
            </button>
            <button v-if="mode === 'bilingual'" type="button" class="translation-item"
              @click="run(() => emit('stop'))">
              <SnapshotTranslationIcon class="translation-mode-icon" name="original" />
              <span>{{ t('snapshot_translation.stop') }}</span>
            </button>
          </div>
          <p v-if="message" class="translation-status">{{ t(message) }}</p>
          <button v-if="canResume" class="translation-item translation-recovery" type="button" @click="run(() => emit('resume'))">
            {{ t('snapshot_translation.resume_bilingual') }}
          </button>
          <button v-if="retryable" class="translation-item translation-recovery" type="button" @click="run(() => emit('retry'))">{{ t('snapshot_translation.retry') }}</button>
          <button v-if="status === 'stale'" class="translation-item translation-recovery" type="button" @click="run(() => emit('refresh'))">{{ t('snapshot_translation.refresh') }}</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import SnapshotTranslationIcon from './SnapshotTranslationIcon.vue'

import type { BookmarkTranslationEvent, BookmarkTranslationLanguage } from '@slax-reader/contracts/bookmark-translation'
import { vOnClickOutside } from '@vueuse/components'
import type { BookmarkTranslationMode } from '~/composables/bookmark/useBookmarkTranslation'
import { useExclusivePopover } from '~/composables/useExclusivePopover'

const props = defineProps<{
  locked: boolean
  status: 'idle' | 'loading' | Extract<BookmarkTranslationEvent, { type: 'done' }>['status']
  mode: BookmarkTranslationMode
  language: BookmarkTranslationLanguage | ''
  canResume: boolean
  completion?: Extract<BookmarkTranslationEvent, { type: 'done' }>
}>()
const emit = defineEmits<{ choose: [language: BookmarkTranslationLanguage]; stop: []; resume: []; retry: []; refresh: []; upgrade: [] }>()
const { t } = useI18n()
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const panelId = useId()
const { isOpen, open, toggle, close } = useExclusivePopover()
const choices = shallowRef<BookmarkTranslationLanguage[]>(['zh-Hans', 'en'])
const retryable = computed(() => props.mode === 'bilingual' && ['partial', 'failed', 'busy'].includes(props.status))
const triggerLabel = computed(() => t(props.locked ? 'snapshot_translation.pro_required' : 'snapshot_translation.action'))
const message = computed(() => {
  if (props.mode === 'original') return ''
  if (props.completion?.reason === 'same_language') return 'snapshot_translation.same_language'
  if (props.completion?.reason === 'article_limit') return 'snapshot_translation.article_limit'
  return ['idle', 'complete', 'loading'].includes(props.status) ? '' : `snapshot_translation.${props.status}`
})

onBeforeUnmount(close)

function orderLanguages() {
  choices.value = navigator.language.toLowerCase().split('-')[0] === 'en' ? ['en', 'zh-Hans'] : ['zh-Hans', 'en']
}

function activate(event: MouseEvent) {
  if (props.locked) {
    emit('upgrade')
    return
  }
  orderLanguages()
  if (event instanceof PointerEvent && event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) open()
  else toggle()
}

function onPointerEnter(event: PointerEvent) {
  if (!props.locked && event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) {
    orderLanguages()
    open()
  }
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

function run(action: () => void) {
  close()
  trigger.value?.focus({ preventScroll: true })
  action()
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
  color: var(--slax-accent);
  cursor: pointer;
  transition: background-color var(--slax-dur-fast), color var(--slax-dur-fast);
}
.translation-trigger:is(:hover, [aria-expanded='true']):not(:disabled) {
  background: var(--slax-accent-bg);
  color: var(--slax-text);
}
.translation-trigger-icon { inline-size: 17px; block-size: 17px; }
.translation-trigger:focus-visible,
.translation-item:focus-visible {
  outline: 2px solid var(--slax-accent);
  outline-offset: -2px;
}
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
.translation-popover,
.translation-modes {
  display: grid;
  gap: 4px;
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
}
:global([data-slax-theme='eink'] .translation-popover) { box-shadow: none; }
:global([data-slax-theme='eink'] :is(.translation-trigger, .translation-popover-enter-active, .translation-popover-leave-active)) { transition: none; }
</style>
