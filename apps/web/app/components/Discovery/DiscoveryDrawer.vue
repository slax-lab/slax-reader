<template>
  <Teleport to="body">
    <Transition name="dd">
      <div v-if="collection" class="discovery-drawer" @keydown.esc="emit('close')" @keydown.tab="trapFocus">
        <div class="dd-scrim" aria-hidden="true" @click="emit('close')"></div>
        <aside ref="panel" class="dd-panel" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
          <header class="dd-head">
            <button ref="closeButton" class="dd-close" type="button" :aria-label="$t('page.discovery.close')" @click="emit('close')">×</button>
            <DiscoveryAvatar class="dd-mark" :collection="collection" />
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
          <p v-if="loading" class="dd-status" role="status">{{ $t('page.discovery.drawer_loading') }}</p>
          <p v-else-if="failed" class="dd-status" role="status">{{ $t('page.discovery.drawer_failed') }}</p>
          <ol v-else class="dd-list">
            <li v-for="(article, position) in articles" :key="article.bookmark_uuid">
              <a
                class="dd-item"
                :href="eventEntryUrl(`/${locale}/b/${article.bookmark_uuid}`, 'discovery')"
                target="_blank"
                rel="noopener noreferrer"
                :data-discovery-article="article.bookmark_uuid"
                :data-collection-id="collection.code"
                data-placement="panel"
                :data-position="position"
                data-match="false"
              >
                <span class="dd-item-title">{{ article.title_translations?.[locale] || article.alias_title || article.title || article.target_url }}</span>
                <span class="dd-item-meta">{{ [article.site_name || article.host_url, formatDay(article.published_at || article.starred_at || article.created_at)].filter(Boolean).join(' · ') }}</span>
              </a>
            </li>
          </ol>
          <NuxtLink class="dd-all" :to="eventEntryUrl(`/${locale}/c/${collection.code}`, 'discovery')" data-discovery-element="discovery_collection_page_open" :data-collection-id="collection.code">{{ $t('page.discovery.drawer_all', { count: collection.article_count }) }} →</NuxtLink>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import SubscribeCollectionButton from '@/components/Collection/SubscribeCollectionButton.vue'
import DiscoveryAvatar from '@/components/Discovery/DiscoveryAvatar.vue'

import { discoveryUpdatedLabel } from '~/utils/discovery'
import { eventEntryUrl } from '~/utils/eventAttribution'

import { formatDate } from '@commons/frontend-utils/date'
import type { DiscoveryCollection } from '@slax-reader/contracts/collections'
import type { UserShareCollectInfoResp, UserShareCollectListItem } from '@slax-reader/contracts/interface'

const props = defineProps<{
  collection: DiscoveryCollection | null
  subscribed: boolean
  now: number
}>()

const emit = defineEmits<{ close: []; update: [subscribed: boolean] }>()

const { t, locale } = useI18n()
const titleId = useId()
const closeButton = ref<HTMLButtonElement>()
const updatedLabel = computed(() => (props.collection ? discoveryUpdatedLabel(t, props.collection.previews[0]?.added_at, props.now) : ''))

// The page only carries each Collection's two newest articles; the panel reads the public Collection page when it opens
const PANEL_ARTICLES = 6
const requestFetch = useRequestFetch()
const articles = ref<UserShareCollectListItem[]>([])
const loading = ref(false)
const failed = ref(false)
watch(
  () => props.collection?.code,
  async code => {
    articles.value = []
    failed.value = false
    loading.value = false
    if (!code || !import.meta.client) return
    loading.value = true
    try {
      const info = await requestFetch<UserShareCollectInfoResp>(`/api/collection/${encodeURIComponent(code)}`)
      if (props.collection?.code === code) articles.value = (info?.list ?? []).slice(0, PANEL_ARTICLES)
    } catch {
      if (props.collection?.code === code) failed.value = true
    } finally {
      if (props.collection?.code === code) loading.value = false
    }
  },
  { immediate: true }
)

const formatDay = (value: string | undefined) => {
  if (!value) return ''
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
  width: min(560px, 100vw);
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
  display: flex;
  flex-direction: column;
  gap: 6px;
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

.dd-item-title {
  font-size: var(--slax-fs-body);
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.dd-item-meta {
  color: var(--slax-text-light);
  font-size: var(--slax-fs-tag);
}

.dd-status {
  margin: 0;
  padding: 24px;
  color: var(--slax-text-light);
  font-size: var(--slax-fs-meta);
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
