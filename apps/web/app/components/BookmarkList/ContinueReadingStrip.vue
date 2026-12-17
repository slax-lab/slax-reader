<template>
  <section v-if="items.length" class="continue-reading" :aria-label="$t('page.bookmarks_index.continue_reading.title')">
    <div class="cr-header">
      <h2 class="cr-heading">{{ $t('page.bookmarks_index.continue_reading.title') }}</h2>
      <button type="button" class="cr-close" @click="hide">{{ $t('page.bookmarks_index.continue_reading.close') }}</button>
    </div>
    <ul class="cr-list">
      <li v-for="item in items" :key="item.id" class="cr-card" :class="{ 'menu-open': openId === item.id }">
        <NuxtLink class="cr-link" :to="eventEntryUrl(`/b/${item.id}`, 'continue_reading')" target="_blank" rel="noopener noreferrer">
          <span class="cr-title">{{ item.title || $t('page.bookmarks_index.continue_reading.untitled') }}</span>
          <span class="cr-bar" aria-hidden="true"><i :style="{ width: `${item.percent}%` }" /></span>
          <span class="cr-meta">
            <span class="cr-site">{{ item.site }}</span>
            <span class="cr-progress">{{ $t('page.bookmarks_index.continue_reading.progress', { percent: item.percent, time: formatReadAt(item.readAt) }) }}</span>
          </span>
        </NuxtLink>
        <button
          :ref="el => setTrigger(item.id, el)"
          type="button"
          class="cr-more"
          aria-haspopup="menu"
          :aria-expanded="openId === item.id"
          :aria-label="$t('page.bookmarks_index.continue_reading.more_actions')"
          @click.stop="toggleMenu(item.id)"
          @keydown.down.prevent="openMenu(item.id)"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.25" /><circle cx="8" cy="8" r="1.25" /><circle cx="12.5" cy="8" r="1.25" /></svg>
        </button>
        <div v-if="openId === item.id" ref="menuEl" class="cr-menu" role="menu" @keydown="onMenuKeydown">
          <button v-for="action in ACTIONS" :key="action" type="button" role="menuitem" class="cr-menu-item" :class="{ danger: action === 'delete' }" tabindex="-1" @click.stop="run(action, item)">
            {{ $t(`page.bookmarks_index.continue_reading.${action}`) }}
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script lang="ts" setup>
import { type ComponentPublicInstance, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

import type { ContinueReadingItem } from '@/utils/continueReading'
import { eventEntryUrl } from '@/utils/eventAttribution'
import { eventLog } from '~/utils/analytics'

import { useLocalBookmarks } from '@/composables/bookmark/useLocalBookmarks'
import Toast, { ToastType } from '~/components/Toast'

type Action = 'remove' | 'archive' | 'delete'
const ACTIONS: Action[] = ['remove', 'archive', 'delete']

const emit = defineEmits<{ (e: 'hide'): void }>()
const { t, locale } = useI18n()

const trackClick = (elementId: string) => eventLog({ event_name: 'element_clicked', properties: { screen_name: 'bookmarks', element_id: elementId } })
const hide = () => {
  trackClick('continue_reading_hide_button')
  emit('hide')
}
const local = useLocalBookmarks()
const { items } = local.watchContinueReading()

const openId = ref<string | null>(null)
const menuEl = ref<HTMLElement[]>([])
const triggers = new Map<string, HTMLElement>()
const setTrigger = (id: string, el: Element | ComponentPublicInstance | null) => {
  if (el instanceof HTMLElement) triggers.set(id, el)
  else triggers.delete(id)
}

const menuItems = () => Array.from(menuEl.value[0]?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
const openMenu = async (id: string) => {
  openId.value = id
  await nextTick()
  menuItems()[0]?.focus()
}
const closeMenu = (restoreFocus = false) => {
  const id = openId.value
  openId.value = null
  if (restoreFocus && id) triggers.get(id)?.focus()
}
const toggleMenu = (id: string) => (openId.value === id ? closeMenu() : openMenu(id))

const onMenuKeydown = (e: KeyboardEvent) => {
  const list = menuItems()
  const i = list.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'Escape') {
    e.preventDefault()
    closeMenu(true)
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const next = (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length
    list[next]?.focus()
  } else if (e.key === 'Tab') {
    closeMenu()
  }
}

const onDocumentClick = (e: MouseEvent) => {
  if (openId.value && !menuEl.value[0]?.contains(e.target as Node)) closeMenu()
}
onMounted(() => document.addEventListener('click', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))

const apply = (action: Action, id: string) => {
  if (action === 'remove') return local.dismissContinueReading(id)
  if (action === 'archive') return local.setArchive(id, true)
  return local.setTrashed(id, true)
}

const DONE_KEY: Record<Action, string> = {
  remove: 'page.bookmarks_index.continue_reading.removed',
  archive: 'common.tips.archive_success',
  delete: 'common.tips.trash_success'
}

const run = async (action: Action, item: ContinueReadingItem) => {
  closeMenu()
  trackClick(`continue_reading_${action}_menu_item`)
  try {
    await apply(action, item.id)
  } catch {
    Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
    return
  }
  Toast.showToast({ text: t(DONE_KEY[action]), type: ToastType.Success })
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
const formatReadAt = (d: Date) => {
  const time = new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86_400_000)
  if (days <= 0) return t('page.bookmarks_index.continue_reading.today', { time })
  if (days === 1) return t('page.bookmarks_index.continue_reading.yesterday', { time })
  return new Intl.DateTimeFormat(locale.value, { month: 'short', day: 'numeric' }).format(d)
}
</script>

<style lang="scss" scoped>
.continue-reading {
  margin-bottom: 24px;
}

.cr-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 10px;
}

.cr-close {
  padding: 3px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font: inherit;
  font-size: var(--slax-fs-tag);
  color: var(--slax-text-light);
  cursor: pointer;

  &:hover {
    background: var(--slax-accent-bg);
    color: var(--slax-text);
  }

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
  }
}

.cr-heading {
  margin: 0;
  font-size: var(--slax-fs-aux);
  font-weight: 500;
  color: var(--slax-text-muted);
}

.cr-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cr-card {
  position: relative;
  min-width: 0;
  background: var(--slax-surface);
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius);
  box-shadow: var(--slax-shadow-sm);
  transition:
    box-shadow var(--slax-dur-fast),
    border-color var(--slax-dur-fast);

  &:hover,
  &:focus-within {
    border-color: var(--slax-border-strong);
    box-shadow: var(--slax-shadow-warm);
  }
}

.cr-link {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  padding: 14px 16px 12px;
  border-radius: inherit;
  color: inherit;
  text-decoration: none;

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: 2px;
  }
}

.cr-title {
  display: -webkit-box;
  min-height: 2.8em;
  padding-right: 20px;
  overflow: hidden;
  font-family: var(--slax-font-serif);
  font-size: var(--slax-fs-body);
  line-height: 1.4;
  color: var(--slax-text);
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.cr-bar {
  display: block;
  height: 3px;
  border-radius: 2px;
  background: var(--slax-border);

  i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--slax-accent);
  }
}

.cr-meta {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--slax-fs-tag);
  color: var(--slax-text-light);
  white-space: nowrap;
}

.cr-site {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cr-more {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--slax-text-light);
  cursor: pointer;
  opacity: 0;

  svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
  }

  &:hover {
    background: var(--slax-accent-bg);
    color: var(--slax-text);
  }

  &:focus-visible {
    opacity: 1;
    outline: 2px solid var(--slax-accent);
  }
}

.cr-card:hover .cr-more,
.cr-card:focus-within .cr-more,
.cr-card.menu-open .cr-more {
  opacity: 1;
}

// Touch devices have no hover; keep the control visible.
@media (hover: none) {
  .cr-more {
    opacity: 1;
  }
}

.cr-menu {
  position: absolute;
  top: 36px;
  right: 8px;
  z-index: 20;
  min-width: 160px;
  padding: 4px;
  background: var(--slax-surface-solid);
  border: 1px solid var(--slax-border-strong);
  border-radius: var(--slax-radius-sm);
  box-shadow: var(--slax-shadow-modal);
}

.cr-menu-item {
  display: block;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: 6px;
  background: none;
  font: inherit;
  font-size: var(--slax-fs-aux);
  text-align: left;
  color: var(--slax-text);
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background: var(--slax-accent-bg);
    outline: none;
  }

  &.danger {
    color: var(--slax-danger);
  }
}

@media (max-width: 767px) {
  .cr-list {
    display: flex;
    margin-inline: -16px;
    padding: 2px 16px 6px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: 16px;
  }

  .cr-card {
    flex: 0 0 78%;
    scroll-snap-align: start;
  }
}

[data-slax-theme='eink'] .cr-card {
  border-color: var(--slax-text);
  box-shadow: none;
  transition: none;
}
</style>