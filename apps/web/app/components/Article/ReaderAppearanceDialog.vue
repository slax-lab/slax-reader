<template>
  <dialog ref="dialog" class="reader-appearance" :aria-labelledby="titleId" @close="restoreFocus">
    <header>
      <h2 :id="titleId">{{ t('reader_appearance.title') }}</h2>
      <button type="button" class="close" :aria-label="t('common.operate.close')" @click="dialog?.close()">
        <span aria-hidden="true">×</span>
      </button>
    </header>
    <fieldset>
      <legend>{{ t('reader_appearance.size') }}</legend>
      <div class="choices">
        <label v-for="size in readerTextSizes" :key="size">
          <input type="radio" :name="`${titleId}-size`" :checked="appearance.size === size" @change="emit('change', { ...appearance, size })" />
          <span>{{ t(`reader_appearance.${size}`) }}</span>
        </label>
      </div>
    </fieldset>
    <fieldset>
      <legend>{{ t('reader_appearance.typeface') }}</legend>
      <div class="choices">
        <label v-for="typeface in readerTypefaces" :key="typeface">
          <input type="radio" :name="`${titleId}-typeface`" :checked="appearance.typeface === typeface" @change="emit('change', { ...appearance, typeface })" />
          <span>{{ t(`reader_appearance.${typeface}`) }}</span>
        </label>
      </div>
    </fieldset>
    <button type="button" class="reset" @click="emit('change', defaultReaderTypography)">{{ t('reader_appearance.reset') }}</button>
  </dialog>
</template>

<script setup lang="ts">
import { defaultReaderTypography, readerTextSizes, readerTypefaces, type ReaderTypography } from '~/utils/readerTypography'

defineProps<{ appearance: ReaderTypography }>()
const emit = defineEmits<{ change: [appearance: ReaderTypography] }>()
const { t } = useI18n()
const titleId = useId()
const dialog = ref<HTMLDialogElement>()
let returnFocus: HTMLButtonElement | null = null

function open(trigger: HTMLButtonElement | null) {
  if (!dialog.value) return
  returnFocus = trigger
  trigger?.focus({ preventScroll: true })
  dialog.value.showModal()
}

function restoreFocus() {
  returnFocus?.focus({ preventScroll: true })
  returnFocus = null
}

defineExpose({ open })
</script>

<style scoped>
.reader-appearance {
  position: fixed;
  inset: 0;
  height: fit-content;
  box-sizing: border-box;
  width: min(420px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  margin: auto;
  padding: 20px;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius);
  background: var(--slax-surface-solid);
  color: var(--slax-text);
  box-shadow: var(--slax-shadow-warm);
}
.reader-appearance::backdrop { background: rgba(var(--slax-modal-overlay-rgb), 0.22); }
header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
h2 { margin: 0; font-size: var(--slax-fs-body); font-weight: 600; }
fieldset { margin: 12px 0; padding: 0; min-inline-size: 0; border: 0; }
legend { margin-bottom: 6px; font-size: var(--slax-fs-meta); font-weight: 500; }
.choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
label {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  box-sizing: border-box;
  min-height: 44px;
  padding: 5px;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius-sm);
  font-size: var(--slax-fs-meta);
  cursor: pointer;
}
input { flex: none; margin: 0; appearance: auto; accent-color: var(--slax-accent); }
label:has(:checked) { border-color: var(--slax-accent); background: var(--slax-accent-bg); }
label:hover, button:hover { background: var(--slax-accent-bg); }
label:has(:focus-visible), button:focus-visible { outline: 2px solid var(--slax-accent); outline-offset: 2px; }
button {
  min-height: 44px;
  min-width: 44px;
  border-radius: var(--slax-radius-sm);
  font-size: var(--slax-fs-meta);
}
.close { font-size: var(--slax-fs-h2); }
.reset { padding: 0 12px; }
</style>
