<template>
  <div class="bookmark-capture-recovery">
    <span role="status">{{ $t(accepted ? 'component.bookmark_cell.capture_retry_requested' : 'component.bookmark_cell.capture_unavailable') }}</span>
    <button type="button" :disabled="disabled || busy" @click.stop="retry">
      {{ $t(busy ? 'common.operate.loading' : 'common.operate.refetch') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import type { AddBookmarkResponse } from '@slax-reader/contracts'
import { RESTMethodPath } from '@slax-reader/contracts/const'

const props = defineProps<{ bookmarkUid: string; disabled?: boolean }>()
const busy = defineModel<boolean>('busy', { default: false })
const accepted = ref(false)
onBeforeUnmount(() => { busy.value = false })

async function retry() {
  if (busy.value || props.disabled) return
  busy.value = true
  accepted.value = false
  try {
    const response = await request().post<AddBookmarkResponse>({
      url: RESTMethodPath.ADD_URL_BOOKMARK,
      body: { retry_bookmark_uid: props.bookmarkUid }
    })
    accepted.value = Boolean(response)
  } catch {
    // The shared request handler surfaces the API error.
  } finally {
    busy.value = false
  }
}
</script>

<style scoped lang="scss">
.bookmark-capture-recovery {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  color: var(--slax-text-muted);
  font-size: 14px;
  pointer-events: auto;
}

button {
  min-height: 44px;
  padding: 0 4px;
  color: var(--slax-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

button:focus-visible {
  outline: 2px solid var(--slax-accent);
  outline-offset: 2px;
}

button:disabled {
  color: var(--slax-text-muted);
}
</style>
