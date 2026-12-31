<template>
  <div ref="actions" class="actions" @keydown.esc="dismiss">
    <button ref="settings" class="tool size" :aria-label="t('reader_appearance.title')" :title="t('reader_appearance.title')"
      :aria-expanded="panel === 'settings'" aria-controls="reader-options" @click="toggle('settings')">Aa</button>
    <button v-if="article" ref="share" class="tool" :aria-label="t('page.cp.share')" :title="t('page.cp.share')"
      :aria-expanded="panel === 'share'" aria-controls="reader-options" @click="toggle('share')">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 9.5H5.7A1.7 1.7 0 0 0 4 11.2v8.1A1.7 1.7 0 0 0 5.7 21h12.6a1.7 1.7 0 0 0 1.7-1.7v-8.1a1.7 1.7 0 0 0-1.7-1.7h-1.8M12 15V2.5m-4.5 4.4L12 2.5l4.5 4.4"/>
      </svg>
    </button>
    <template v-if="article && !owner">
      <span class="divider" />
      <SnapshotForkButton :key="article.bookmark_uuid" :bookmark-uid="article.bookmark_uuid" :viewer-fork-status="article.viewer_fork_status" />
    </template>
    <section v-show="panel" id="reader-options" class="popover" aria-labelledby="options-title">
      <header>
        <h2 id="options-title">{{ t(panel === 'share' ? 'page.cp.share' : 'reader_appearance.title') }}</h2>
        <button ref="close" class="tool" :aria-label="t('common.operate.close')" @click="dismiss"><AppIcon name="rss.close" :size="16" /></button>
      </header>
      <template v-if="panel === 'share'">
        <p>{{ article?.title }}</p>
        <input ref="link" readonly :value="permalink" :aria-label="t('page.cp.link')" @focus="link?.select()" />
        <button class="copy" @click="copy">{{ t('page.c_index.copy_link') }}</button>
      </template>
      <template v-else>
        <fieldset>
          <legend>{{ t('page.cp.theme') }}</legend>
          <div class="choices">
            <button v-for="mode in ['light', 'dark', 'eink']" :key="mode" :aria-pressed="colorMode.value === mode" @click="colorMode.preference = mode">
              <AppIcon :name="'theme.' + mode" :size="15" />{{ t('common.theme.' + mode) }}
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>{{ t('reader_appearance.size') }}</legend>
          <div class="choices">
            <button v-for="size in readerTextSizes" :key="size" :aria-pressed="appearance.size === size"
              @click="$emit('appearance', { size })">{{ t('reader_appearance.' + size) }}</button>
          </div>
        </fieldset>
        <footer>
          <PublicLanguageSwitch with-icon />
          <button @click="reset">{{ t('reader_appearance.reset') }}</button>
        </footer>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '~/components/AppIcon.vue'
import PublicLanguageSwitch from '~/components/PublicLanguageSwitch.vue'
import SnapshotForkButton from '~/components/Snapshot/SnapshotForkButton.vue'

import { localizedPath } from '~/utils/publicLanguage'
import { defaultReaderTypography, readerTextSizes, type ReaderTypography } from '~/utils/readerTypography'

import type { SnapshotBookmarkDetail } from '@commons/frontend-types/models'
import { copyText } from '@commons/frontend-utils/string'
import { onClickOutside } from '@vueuse/core'
import Toast, { ToastType } from '~/components/Toast'

defineProps<{ article?: SnapshotBookmarkDetail; owner?: boolean; appearance: ReaderTypography }>()
const emit = defineEmits<{ appearance: [value: ReaderTypography] }>()
const { locale, t } = useI18n()
const colorMode = useColorMode()
const route = useRoute()
const origin = useRequestURL().origin
const permalink = computed(() => origin + localizedPath(route.path, locale.value))
const actions = ref<HTMLElement>()
const settings = ref<HTMLButtonElement>()
const share = ref<HTMLButtonElement>()
const close = ref<HTMLButtonElement>()
const link = ref<HTMLInputElement>()
const panel = ref<'settings' | 'share'>()
onClickOutside(actions, () => { panel.value = undefined })
watch(() => route.path, () => { panel.value = undefined })

async function toggle(name: 'settings' | 'share') {
  panel.value = panel.value === name ? undefined : name
  await nextTick()
  if (panel.value) close.value?.focus()
}

function dismiss() {
  if (!panel.value) return
  const trigger = panel.value === 'share' ? share : settings
  panel.value = undefined
  trigger.value?.focus()
}

function reset() {
  colorMode.preference = 'light'
  emit('appearance', defaultReaderTypography)
}

async function copy() {
  try {
    await copyText(permalink.value)
    Toast.showToast({ text: t('common.tips.share_success') })
    dismiss()
  } catch {
    link.value?.select()
    Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
  }
}
</script>

<style scoped lang="scss">
.actions, header, footer, .choices, .choices button { display: flex; align-items: center; }
.actions { margin-left: auto; color: var(--slax-text); flex: none; }
.size { font: 500 20px/1 var(--slax-font-serif); letter-spacing: -.06em; }
.divider { width: 1px; height: 18px; background: var(--slax-border-strong); margin: 0 16px 0 8px; }
.popover {
  position: absolute;
  top: calc(100% + 8px);
  right: calc(env(safe-area-inset-right) + 14px);
  width: min(324px, 100% - 28px);
  max-height: calc(100dvh - var(--slax-header-height) - 32px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  overflow: auto;
  background: var(--slax-surface-solid);
  color: var(--slax-text);
  padding: 6px 18px 12px;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius);
  box-shadow: var(--slax-shadow-modal);
  font-size: var(--slax-fs-aux);
}
header, footer { justify-content: space-between; }
header h2 { font-size: var(--slax-fs-body); font-weight: 600; }
.popover > header > button { margin-right: -10px; }
p { overflow-wrap: anywhere; line-height: 1.6; }
fieldset { min-width: 0; margin: 6px 0 14px; }
legend { color: var(--slax-text-muted); margin-bottom: 6px; }
.choices { gap: 5px; }
.choices button, input, .copy {
  min-width: 0;
  min-height: 44px;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius-sm);
  width: 100%;
  justify-content: center;
  gap: 5px;
}
.choices button[aria-pressed="true"] { background: var(--slax-accent-bg); color: var(--slax-accent); border-color: currentColor; font-weight: 600; }
footer { border-top: 1px solid var(--slax-border); padding-top: 6px; }
footer button { color: var(--slax-accent); min-height: 44px; }
input { margin: 12px 0; padding: 0 10px; background: var(--slax-bg); color: inherit; }
.copy { background: var(--slax-accent); color: var(--slax-btn-text); margin-bottom: 6px; }
@media (max-width: 599px) {
  .divider { display: none; }
  .actions :deep(.fork-label) { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
  .actions :deep(.fork-toolbar .fork-button) { padding: 0; }
  .actions :deep(.fork-toolbar .fork-button::before) { inset: 4px; }
}
</style>
