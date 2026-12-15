<template>
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g v-if="name === 'ai'">
      <path d="M2.4 12.6 5.8 4.8l3.4 7.8M3.5 10.1h4.6M10.5 11.5h7M14 9.6v1.9m2 0c-.6 3-2.8 5.2-5.6 6.1m1.7-4.1c1.1 1.7 2.7 3.1 5.1 4.1" />
      <path d="M14.6 2.1c.3 1.9 1 2.6 2.8 2.9-1.8.3-2.5 1-2.8 2.9-.3-1.9-1-2.6-2.8-2.9 1.8-.3 2.5-1 2.8-2.9Z" fill="currentColor" stroke="none" />
    </g>
    <g v-else-if="name === 'original'">
      <path d="M11.5 3.2H5.8a1.5 1.5 0 0 0-1.5 1.5v10.6a1.5 1.5 0 0 0 1.5 1.5h8.4a1.5 1.5 0 0 0 1.5-1.5V7.4l-4.2-4.2Zm0 0v4.2h4.2M7.4 10.5h5.2m-5.2 3h5.2" />
    </g>
    <g v-else-if="name === 'translation'">
      <path d="M3 5.3h14v8.3h-6.2l-3.5 2.7v-2.7H3zM6.2 8.3h7.6m-7.6 2.4h5.2" />
    </g>
    <g v-else>
      <rect x="3" y="3.6" width="14" height="5" rx="1.3" />
      <rect x="3" y="11.4" width="14" height="5" rx="1.3" />
      <path d="M6.2 6.1h5.2m-5.2 7.8h7.6" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import type { BookmarkTranslationMode } from '~/composables/bookmark/useBookmarkTranslation'

defineProps<{ name: 'ai' | BookmarkTranslationMode }>()
</script>
