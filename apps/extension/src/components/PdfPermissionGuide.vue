<script setup lang="ts">
import { $t } from '@/utils/locale'
</script>

<template>
  <div class="permission-guide">
    <ol>
      <li>{{ $t('pdf_save.permission_step_settings') }}</li>
      <li>
        <span>{{ $t('pdf_save.permission_step_toggle') }}</span>
        <div class="switch-demo" role="img" :aria-label="$t('pdf_save.permission_image')">
          <span class="switch-demo-label" aria-hidden="true">{{ $t('pdf_save.permission_toggle_label') }}</span>
          <span class="switch-demo-track" aria-hidden="true"><span class="switch-demo-thumb"></span></span>
        </div>
      </li>
      <li>{{ $t('pdf_save.permission_step_return') }}</li>
    </ol>
  </div>
</template>

<style scoped>
.permission-guide ol { list-style: none; padding: 0; margin: 12px 0 0; counter-reset: setup; display: grid; gap: 12px; }
.permission-guide li { counter-increment: setup; display: grid; grid-template-columns: 22px 1fr; gap: 6px 10px; align-items: start; font-size: 13px; line-height: 22px; color: var(--collect-text); overflow-wrap: anywhere; }
.permission-guide li::before { content: counter(setup); display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--collect-tint); color: var(--collect-text); font-size: 12px; font-weight: 500; }
.permission-guide .switch-demo { grid-column: 2; }
/* DESIGN EXCEPTION (DESIGN.md section 9, third-party surface): this row imitates Chrome's own "Allow access to
   file URLs" setting in its on state so users can recognise it. Its blue and shape intentionally follow Chrome,
   not the Extension palette, and must not be reused for Extension controls. */
.switch-demo {
  --chrome-switch-on: #0b57d0;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; padding: 0 12px;
  border: 1px solid var(--collect-border); border-radius: 8px; background: var(--collect-surface);
}
.switch-demo-label { font-size: 13px; line-height: 18px; color: var(--collect-text); overflow-wrap: anywhere; }
.switch-demo-track { position: relative; flex: none; width: 36px; height: 20px; border-radius: 10px; background: var(--chrome-switch-on); }
.switch-demo-thumb { position: absolute; top: 3px; right: 3px; width: 14px; height: 14px; border-radius: 50%; background: #fff; }
</style>
