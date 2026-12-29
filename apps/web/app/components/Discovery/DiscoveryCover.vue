<template>
  <article class="discovery-cover" :style="{ '--cover-color': color }">
    <div class="dc-art" aria-hidden="true">
      <DiscoveryArt :src="cover" :mark="discoveryMark(collection.name)" :avatar="collection.avatar" />
      <span v-if="badge" class="dc-badge">{{ badge }}</span>
    </div>
    <div class="dc-panel">
      <h3 ref="heading" class="dc-name">
        <button type="button" class="dc-open" :aria-label="$t('page.discovery.open_collection', { name: collection.name })" @click="emit('open', $event)">
          {{ collection.name }}
        </button>
      </h3>
      <p v-if="latest" class="dc-latest" :class="{ 'is-single-line': nameWraps }">{{ latest.title }}</p>
      <div class="dc-foot">
        <span class="dc-meta">
          {{ $t('page.discovery.article_count', { count: collection.article_count }) }}<span v-if="updatedLabel" class="dc-meta-wide"> · {{ updatedLabel }}</span>
        </span>
        <SubscribeCollectionButton
          class="dc-follow"
          :collection-code="collection.code"
          :subscribed="subscribed"
          :label="$t('page.discovery.subscribe_label', { name: collection.name })"
          placement="cover"
          source="discovery"
          compact
          stay-on-page
          @update="value => emit('update', value)"
        />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import SubscribeCollectionButton from '@/components/Collection/SubscribeCollectionButton.vue'
import DiscoveryArt from '@/components/Discovery/DiscoveryArt.vue'

import { discoveryCoverColor, discoveryMark, discoveryUpdatedLabel } from '~/utils/discovery'

import type { DiscoveryCollection } from '@slax-reader/contracts/collections'
import { useResizeObserver } from '@vueuse/core'

const props = defineProps<{
  collection: DiscoveryCollection
  subscribed: boolean
  now: number
}>()

const emit = defineEmits<{ open: [event: MouseEvent]; update: [subscribed: boolean] }>()

const { t } = useI18n()
const heading = useTemplateRef<HTMLElement>('heading')
const nameWraps = ref(false)

// Keep the name and preview within three lines as fonts and card widths change.
useResizeObserver(heading, ([entry]) => {
  if (!entry) return
  const lineHeight = Number.parseFloat(getComputedStyle(entry.target).lineHeight)
  nameWraps.value = entry.contentRect.height > lineHeight * 1.5
})

const color = computed(() => discoveryCoverColor(props.collection.code))
const latest = computed(() => props.collection.previews[0])
const cover = computed(() => props.collection.previews.find(preview => preview.cover)?.cover ?? '')
const updatedLabel = computed(() => discoveryUpdatedLabel(t, latest.value?.added_at, props.now))
const badge = computed(() => {
  if (props.collection.recommended) return t('page.discovery.recommended')
  if (props.collection.week_count) return t('page.discovery.week_badge', { count: props.collection.week_count })
  return updatedLabel.value
})
</script>

<style lang="scss" scoped>
.discovery-cover {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius);
  background: var(--slax-surface-solid);
  color: var(--slax-text);
  box-shadow: var(--slax-shadow-sm);

  @media (hover: hover) {
    &:hover {
      border-color: var(--slax-border-strong);
      box-shadow: var(--slax-discovery-cover-shadow);
    }

    @media (prefers-reduced-motion: no-preference) {
      transition:
        transform var(--slax-dur-normal) var(--slax-ease-spring),
        box-shadow var(--slax-dur-normal) ease,
        border-color var(--slax-dur-fast) ease;

      html:not([data-slax-theme='eink']) &:hover {
        transform: translateY(-2px) scale(1.02);
      }
    }
  }

  &:has(.dc-open:active) {
    background: var(--slax-accent-bg);
  }

  &:has(.dc-open:focus) {
    border-color: var(--slax-accent);

    @media (forced-colors: active) {
      border-color: Highlight;
    }
  }
}

.dc-art {
  --discovery-art-mark-size: 112px;

  position: relative;
  flex: none;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  background: color-mix(in srgb, var(--slax-discovery-cover-text) 8%, var(--cover-color));

  @media (max-width: 768px) {
    --discovery-art-mark-size: 72px;
  }
}

.dc-badge {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--slax-discovery-cover-border);
  background: var(--slax-discovery-badge-bg);
  -webkit-backdrop-filter: var(--slax-blur);
  backdrop-filter: var(--slax-blur);
  color: var(--slax-discovery-badge-text);
  font-size: var(--slax-fs-tag);
  line-height: 1.5;
}

.dc-panel {
  container: collection-panel / inline-size;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 16px 16px 14px;

  @media (max-width: 768px) {
    gap: 6px;
    padding: 12px;
  }
}

.dc-name {
  margin: 0;
  font-family: var(--slax-font-serif);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.25;

  @media (max-width: 768px) {
    font-size: 17px;
  }
}

// The name button covers the whole card, so a click anywhere opens the Collection; the subscribe button sits above it
.dc-open {
  display: -webkit-box;
  padding: 0;
  overflow: hidden;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  &:focus {
    outline: none;
  }
}

.dc-latest {
  display: -webkit-box;
  min-height: 2lh;
  margin: 0;
  overflow: hidden;
  font-size: var(--slax-fs-aux);
  line-height: 1.5;
  color: var(--slax-text-muted);
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;

  &.is-single-line {
    min-height: 1lh;
    -webkit-line-clamp: 1;
  }
}

.dc-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 4px;

  :deep(.collection-action-btn) {
    border-radius: 999px;
  }
}

.dc-meta {
  flex: 1;
  min-width: min(4em, 100%);
  overflow: hidden;
  font-size: var(--slax-fs-tag);
  color: var(--slax-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dc-meta-wide {
  @media (max-width: 768px) {
    display: none;
  }
}

.dc-follow {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  margin-left: auto;

  &:focus,
  :deep(button:focus) {
    border-color: var(--slax-accent);
    outline: none;

    @media (forced-colors: active) {
      border-color: Highlight;
    }
  }
}
</style>
