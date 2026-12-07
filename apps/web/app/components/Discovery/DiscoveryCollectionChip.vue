<template>
  <div class="discovery-chip">
    <button type="button" class="dch-open" :aria-label="$t('page.discovery.open_collection', { name: collection.name })" @click="emit('open', $event)">
      <span class="dch-mark" :style="{ background: discoveryCoverColor(collection.code) }" aria-hidden="true">{{ discoveryMark(collection.name) }}</span>
      <span class="dch-name">{{ collection.name }}</span>
    </button>
    <SubscribeCollectionButton
      v-if="withSubscribe"
      class="dch-follow"
      :collection-code="collection.code"
      :subscribed="subscribed"
      :label="$t('page.discovery.subscribe_label', { name: collection.name })"
      :placement="placement"
      source="discovery"
      compact
      stay-on-page
      @update="value => emit('update', value)"
    />
  </div>
</template>

<script setup lang="ts">
import SubscribeCollectionButton from '@/components/Collection/SubscribeCollectionButton.vue'

import { discoveryCoverColor, discoveryMark } from '~/utils/discovery'

import type { DiscoveryCollection } from '@slax-reader/contracts/collections'

withDefaults(
  defineProps<{
    collection: DiscoveryCollection
    subscribed: boolean
    placement: string
    withSubscribe?: boolean
  }>(),
  { withSubscribe: true }
)

const emit = defineEmits<{ open: [event: MouseEvent]; update: [subscribed: boolean] }>()
</script>

<style lang="scss" scoped>
.discovery-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.dch-open {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--slax-text-muted);
  cursor: pointer;
  font: inherit;
  font-size: var(--slax-fs-aux);

  &:hover .dch-name {
    color: var(--slax-accent);
  }

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: 2px;
    border-radius: 4px;
  }
}

.dch-mark {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 1px solid var(--slax-discovery-cover-border);
  border-radius: 5px;
  color: var(--slax-discovery-cover-text);
  font-family: var(--slax-font-serif);
  font-size: 12px;
}

.dch-name {
  overflow: hidden;
  color: var(--slax-text);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dch-follow {
  flex-shrink: 0;
}
</style>
