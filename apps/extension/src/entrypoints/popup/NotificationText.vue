<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'

import { $t } from '@/utils/locale'

import { fitNotificationSubject } from './notificationSubject'
import type { PopupNotification } from '@commons/frontend-types/frontend'
import { useElementSize } from '@vueuse/core'

const props = defineProps<{ item: PopupNotification }>()
const status = computed(() => $t(props.item.kind === 'save' ? 'action_popup.saved' : 'action_popup.new_content'))
const subject = computed(() => props.item.title.trim().replace(/\s+/g, ' '))
const fullText = computed(() => subject.value ? `${subject.value} ${status.value}` : status.value)
const visibleSubject = ref(subject.value)
const copy = useTemplateRef<HTMLSpanElement>('copy')
const measure = useTemplateRef<HTMLSpanElement>('measure')
const measuredSubject = useTemplateRef<HTMLSpanElement>('measuredSubject')
const { width } = useElementSize(copy)

watch([width, subject, status, measure, measuredSubject], ([available, title, , probe, probeSubject]) => {
  if (!available || !title || !probe || !probeSubject) {
    visibleSubject.value = title
    return
  }
  visibleSubject.value = fitNotificationSubject(title, candidate => {
    probeSubject.textContent = candidate
    return probe.getBoundingClientRect().width <= available
  })
}, { flush: 'post', immediate: true })
</script>

<template>
  <span ref="copy" class="notification-copy" :title="fullText">
    <span class="sr-only">{{ fullText }}</span>
    <span v-if="subject" class="notification-subject" aria-hidden="true">{{ visibleSubject }}</span>
    <span class="notification-status" aria-hidden="true">{{ status }}</span>
    <span v-if="subject" ref="measure" class="notification-measure" aria-hidden="true">
      <span ref="measuredSubject" class="notification-subject" />
      <span class="notification-status">{{ status }}</span>
    </span>
  </span>
</template>

<style scoped>
.notification-copy,
.notification-measure {
  display: flex;
  align-items: baseline;
  gap: 3px;
  white-space: nowrap;
}

.notification-copy {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.notification-subject {
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
}

.notification-status {
  flex: none;
  color: var(--popup-notification-status);
  font-size: 12px;
  font-weight: 400;
  line-height: 16px;
}

.notification-measure {
  position: absolute;
  inline-size: max-content;
  visibility: hidden;
  pointer-events: none;
}
</style>
