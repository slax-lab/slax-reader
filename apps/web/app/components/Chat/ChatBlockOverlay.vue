<template>
  <dialog
    ref="dialog"
    class="chat-block-overlay"
    :aria-label="$t(kind === 'table' ? 'component.chat_block_overlay.table' : 'component.chat_block_overlay.code')"
    @close="emits('close')"
    @click.self="dialog?.close()"
  >
    <div class="chat-block-overlay-header">
      <span>{{ $t(kind === 'table' ? 'component.chat_block_overlay.table' : 'component.chat_block_overlay.code') }}</span>
      <button type="button" class="chat-block-overlay-close" @click="dialog?.close()">{{ $t('component.chat_block_overlay.close') }}</button>
    </div>
    <!-- Same sanitized markup already rendered in the chat answer -->
    <div class="chat-block-overlay-body" v-html="html"></div>
  </dialog>
</template>

<script lang="ts" setup>
import { onMounted, ref } from 'vue'

defineProps<{
  html: string
  kind: 'code' | 'table'
}>()

const emits = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement>()

// showModal() provides the top layer, focus containment, and Escape handling
onMounted(() => dialog.value?.showModal())
</script>

<style lang="scss" scoped>
.chat-block-overlay {
  // The global reset zeroes margins; restore the UA auto margins that center a modal dialog
  margin: auto;
  width: min(1100px, 92vw);
  max-height: 86vh;
  padding: 0;
  color: var(--slax-text);
  background: var(--slax-surface-solid);
  border: 1px solid var(--slax-border-strong);
  border-radius: var(--slax-radius);
  box-shadow: var(--slax-shadow-modal);

  &::backdrop {
    background: rgba(0, 0, 0, 0.35);
  }
}

// E-ink: no translucent dimming, keep a flat light veil
:global([data-slax-theme='eink']) .chat-block-overlay::backdrop {
  background: rgba(255, 255, 255, 0.85);
}

.chat-block-overlay-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  font-size: var(--slax-fs-aux);
  color: var(--slax-text-muted);
  border-bottom: 1px solid var(--slax-border);
}

.chat-block-overlay-close {
  padding: 3px 10px;
  font: inherit;
  color: var(--slax-text);
  background: transparent;
  border: 1px solid var(--slax-border-strong);
  border-radius: var(--slax-radius-sm);
  cursor: pointer;
}

.chat-block-overlay-body {
  max-height: calc(86vh - 48px);
  padding: 16px;
  overflow: auto;

  // Centered when the block fits; fills the width and scrolls when it does not
  :deep(pre),
  :deep(table) {
    width: fit-content;
    max-width: 100%;
    margin: 0 auto;
  }

  :deep(pre) {
    padding: 12px 14px;
    overflow-x: auto;
    font-size: var(--slax-fs-meta);
    color: var(--slax-code-text);
    background: var(--slax-code-bg);
    border: 1px solid var(--slax-code-border);
    border-radius: 6px;
  }
  :deep(code) {
    font-family: var(--slax-font-mono);
  }

  :deep(table) {
    display: block;
    overflow-x: auto;
    border-collapse: separate;
    border-spacing: 0;
    font-size: var(--slax-fs-meta);
    line-height: 1.6;
    background: var(--slax-surface-solid);
    border: 1px solid var(--slax-border);
    border-radius: var(--slax-radius-sm);
  }
  :deep(th),
  :deep(td) {
    padding: 8px 12px;
    text-align: left;
    vertical-align: top;
    color: var(--slax-text-muted);
    border-right: 1px solid var(--slax-border);
    border-bottom: 1px solid var(--slax-border);
  }
  :deep(th) {
    font-weight: 600;
    color: var(--slax-text);
  }
  :deep(th:last-child),
  :deep(td:last-child) {
    border-right: none;
  }
  :deep(tr:last-child > td) {
    border-bottom: none;
  }
}
</style>
