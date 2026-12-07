<template>
  <Teleport to="body">
    <Transition name="dd">
      <div v-if="collection" class="discovery-drawer" @keydown.esc="emit('close')" @keydown.tab="trapFocus">
        <div class="dd-scrim" aria-hidden="true" @click="emit('close')"></div>
        <aside ref="panel" class="dd-panel" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
          <header class="dd-head">
            <button ref="closeButton" class="dd-close" type="button" :aria-label="$t('page.discovery.close')" @click="emit('close')">×</button>
            <span class="dd-mark" :style="{ background: discoveryCoverColor(collection.code) }" aria-hidden="true">{{ discoveryMark(collection.name) }}</span>
            <h2 :id="titleId" class="dd-title">{{ collection.name }}</h2>
            <p v-if="collection.description" class="dd-desc">{{ collection.description }}</p>
            <p class="dd-stats">
              <span>{{ $t('page.discovery.article_count', { count: collection.article_count }) }}</span>
              <span v-if="collection.week_count">{{ $t('page.discovery.week_badge', { count: collection.week_count }) }}</span>
              <span v-if="updatedLabel">{{ updatedLabel }}</span>
            </p>
            <SubscribeCollectionButton
              :collection-code="collection.code"
              :subscribed="subscribed"
              :label="$t('page.discovery.subscribe_label', { name: collection.name })"
              placement="drawer"
              source="discovery"
              stay-on-page
              @update="value => emit('update', value)"
            />
          </header>
          <ol class="dd-list">
            <li v-for="article in collection.previews" :key="article.bookmark_uuid">
              <a class="dd-item" :href="`/b/${article.bookmark_uuid}`" target="_blank" rel="noopener noreferrer">
                <span class="dd-item-text">
                  <span class="dd-item-title">{{ article.title || article.url }}</span>
                  <span v-if="article.excerpt" class="dd-item-excerpt">{{ article.excerpt }}</span>
                  <span class="dd-item-meta">{{ [discoveryArticleSource(article), formatDay(article.published_at)].filter(Boolean).join(' · ') }}</span>
                </span>
                <span v-if="article.cover" class="dd-item-cover"><DiscoveryArt :src="article.cover" :color="discoveryCoverColor(collection.code)" :mark="discoveryMark(collection.name)" /></span>
              </a>
            </li>
          </ol>
          <NuxtLink class="dd-all" :to="`/c/${collection.code}`">{{ $t('page.discovery.drawer_all', { count: collection.article_count }) }} →</NuxtLink>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import SubscribeCollectionButton from '@/components/Collection/SubscribeCollectionButton.vue'
import DiscoveryArt from '@/components/Discovery/DiscoveryArt.vue'

import { discoveryArticleSource, discoveryCoverColor, discoveryMark, discoveryUpdatedLabel } from '~/utils/discovery'

import { formatDate } from '@commons/frontend-utils/date'
import type { DiscoveryCollection } from '@slax-reader/contracts/collections'

const props = defineProps<{
  collection: DiscoveryCollection | null
  subscribed: boolean
  now: number
}>()

const emit = defineEmits<{ close: []; update: [subscribed: boolean] }>()

const { t } = useI18n()
const titleId = useId()
const closeButton = ref<HTMLButtonElement>()
const updatedLabel = computed(() => (props.collection ? discoveryUpdatedLabel(t, props.collection.last_added_at, props.now) : ''))

const formatDay = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : formatDate(date, 'YYYY-MM-DD')
}

const panel = ref<HTMLElement>()
// aria-modal: keep Tab inside the panel
const trapFocus = (event: KeyboardEvent) => {
  const focusable = [...(panel.value?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])]
  const first = focusable[0]
  const last = focusable.at(-1)
  if (!first || !last) return
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

// Keep the page behind the panel still while it is open
watch(
  () => props.collection,
  async (collection, previous) => {
    if (!import.meta.client) return
    document.documentElement.style.overflow = collection ? 'hidden' : ''
    if (collection && !previous) {
      await nextTick()
      closeButton.value?.focus()
    }
  }
)

onBeforeUnmount(() => {
  if (import.meta.client) document.documentElement.style.overflow = ''
})
</script>

<style lang="scss" scoped>
.discovery-drawer {
  position: fixed;
  inset: 0;
  z-index: 300;
}

.dd-scrim {
  position: absolute;
  inset: 0;
  background: rgba(20, 16, 12, 0.36);
}

.dd-panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(460px, 100vw);
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  background: var(--slax-surface-solid);
  box-shadow: var(--slax-shadow-modal);
  outline: none;

  @media (max-width: 768px) {
    top: auto;
    width: 100vw;
    max-height: 88vh;
    border-radius: 18px 18px 0 0;
  }
}

.dd-head {
  position: relative;
  padding: 28px 24px 20px;
  border-bottom: 1px solid var(--slax-border);
}

.dd-close {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: var(--slax-accent-bg);
  color: var(--slax-text);
  cursor: pointer;
  font-size: 20px;
  line-height: 1;

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: 2px;
  }
}

.dd-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border: 1px solid var(--slax-discovery-cover-border);
  border-radius: 14px;
  color: var(--slax-discovery-cover-text);
  font-family: var(--slax-font-serif);
  font-size: 26px;
}

.dd-title {
  margin: 16px 0 8px;
  padding-right: 32px;
  font-family: var(--slax-font-serif);
  font-size: 26px;
  font-weight: 600;
  line-height: 1.25;
}

.dd-desc {
  margin: 0;
  color: var(--slax-text-muted);
  font-size: var(--slax-fs-meta);
  line-height: 1.7;
}

.dd-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 12px 0 16px;
  color: var(--slax-text-light);
  font-size: var(--slax-fs-aux);
}

.dd-list {
  margin: 0;
  padding: 4px 24px;
  list-style: none;
}

.dd-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px;
  padding: 16px 0;
  border-bottom: 1px solid var(--slax-border);
  color: var(--slax-text);
  text-decoration: none;

  &:hover .dd-item-title {
    color: var(--slax-accent);
  }

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: 2px;
  }
}

.dd-item-text {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dd-item-title {
  font-size: var(--slax-fs-body);
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.dd-item-excerpt {
  display: -webkit-box;
  overflow: hidden;
  color: var(--slax-text-muted);
  font-size: var(--slax-fs-aux);
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.dd-item-meta {
  color: var(--slax-text-light);
  font-size: var(--slax-fs-tag);
}

.dd-item-cover {
  --discovery-art-mark-size: 32px;

  position: relative;
  width: 84px;
  height: 64px;
  overflow: hidden;
  border-radius: 8px;
}

.dd-all {
  margin: 8px 24px 28px;
  padding: 12px 0;
  color: var(--slax-accent);
  font-size: var(--slax-fs-meta);
  text-align: center;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.dd-enter-active,
.dd-leave-active {
  transition: opacity var(--slax-dur-normal) ease;

  .dd-panel {
    transition: transform var(--slax-dur-normal) var(--slax-ease-spring);
  }
}

.dd-enter-from,
.dd-leave-to {
  opacity: 0;

  .dd-panel {
    transform: translateX(100%);

    @media (max-width: 768px) {
      transform: translateY(100%);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .dd-enter-active,
  .dd-leave-active,
  .dd-enter-active .dd-panel,
  .dd-leave-active .dd-panel {
    transition: none;
  }
}
</style>
