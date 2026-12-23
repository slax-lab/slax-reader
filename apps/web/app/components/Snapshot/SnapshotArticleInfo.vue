<template>
  <div ref="wrapEl" class="article-info">
    <button
      ref="trigger"
      type="button"
      class="article-info-btn"
      :class="{ active: isOpen }"
      :aria-label="$t('component.snapshot_article_info.button')"
      :title="$t('component.snapshot_article_info.button')"
      :aria-expanded="isOpen"
      :aria-controls="cardId"
      @click.stop="toggle"
    >
      <AppIcon name="snapshot.article-info" :size="17" />
    </button>
    <Transition name="article-info-pop">
      <section v-if="isOpen" :id="cardId" class="article-info-card" :aria-labelledby="titleId" v-on-click-outside="onOutside">
        <p v-if="source" class="info-source">{{ source }}</p>
        <h2 :id="titleId" class="info-title">{{ title }}</h2>
        <div class="info-meta">
          <span class="info-current">{{ currentHeading ? $t('component.snapshot_article_info.current', { section: currentHeading.text }) : '' }}</span>
          <span class="info-percent">{{ $t('component.snapshot_article_info.progress', { percent }) }}</span>
        </div>
        <div class="info-bar" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100" :aria-label="$t('component.snapshot_article_info.progress', { percent })">
          <i :style="{ width: `${percent}%` }" />
        </div>
        <nav v-if="headings.length" class="info-toc" :aria-label="$t('component.snapshot_article_info.contents')">
          <ol>
            <li v-for="(heading, index) in headings" :key="index" :class="[`level-${heading.level}`, { current: index === currentIndex }]">
              <button type="button" :aria-current="index === currentIndex ? 'location' : undefined" @click="choose(index)">{{ heading.text }}</button>
            </li>
          </ol>
        </nav>
      </section>
    </Transition>
  </div>
</template>

<script lang="ts" setup>
import AppIcon from '~/components/AppIcon.vue'

import { vOnClickOutside } from '@vueuse/components'
import type { ArticleHeading } from '~/composables/useArticleContext'
import { useExclusivePopover } from '~/composables/useExclusivePopover'

const props = defineProps<{
  source?: string | null
  title: string
  headings: ArticleHeading[]
  currentIndex: number
  /** Page read fraction, 0 to 1. */
  fraction: number
}>()

const emit = defineEmits<{
  jump: [index: number]
}>()

const { isOpen, toggle, close } = useExclusivePopover()

const cardId = useId()
const titleId = useId()
const wrapEl = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)

const percent = computed(() => Math.round(props.fraction * 100))
const currentHeading = computed(() => (props.currentIndex >= 0 ? props.headings[props.currentIndex] : undefined))

// The trigger toggles on its own; ignore outside clicks that land on it.
const onOutside = (event: PointerEvent) => {
  if (trigger.value?.contains(event.target as Node)) return
  close()
}
const choose = (index: number) => {
  close()
  emit('jump', index)
}

// useExclusivePopover closes on Escape; return focus to the trigger when focus was inside the card.
watch(isOpen, open => {
  if (!open && wrapEl.value?.contains(document.activeElement)) trigger.value?.focus()
})

</script>

<style lang="scss" scoped>
.article-info {
  position: relative;
}

.article-info-btn {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  cursor: pointer;
  transition:
    color var(--slax-dur-fast),
    background-color var(--slax-dur-fast);
  color: var(--slax-text-light);
  background: transparent;

  &:hover,
  &.active {
    color: var(--slax-text);
    background: var(--slax-accent-bg);
  }

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: 2px;
  }

  @media (max-width: 768px) {
    width: 44px;
    height: 44px;
  }
}

.article-info-card {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 340px;
  padding: 16px 16px 10px;
  background: var(--slax-surface-solid);
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius);
  box-shadow: var(--slax-shadow-modal);
  z-index: 200;

  @media (max-width: 768px) {
    position: fixed;
    top: calc(var(--slax-header-h-mobile) + 4px);
    left: 12px;
    right: 12px;
    width: auto;
  }
}

.info-source {
  margin: 0 0 6px;
  font-size: var(--slax-fs-tag);
  color: var(--slax-text-light);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.info-title {
  margin: 0 0 10px;
  font-family: var(--slax-font-serif);
  font-size: var(--slax-fs-card);
  font-weight: 500;
  line-height: 1.45;
  color: var(--slax-text);
  overflow-wrap: anywhere;
}

.info-meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  font-size: var(--slax-fs-tag);
  color: var(--slax-text-muted);

  .info-current {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .info-percent {
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
  }
}

.info-bar {
  height: 3px;
  border-radius: 2px;
  background: var(--slax-border);
  overflow: hidden;
  margin-bottom: 10px;

  i {
    display: block;
    height: 100%;
    background: var(--slax-accent);
  }
}

.info-toc {
  margin: 0 -8px;
  padding-top: 6px;
  border-top: 1px solid var(--slax-border);
  max-height: min(320px, 50vh);
  overflow-y: auto;

  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  button {
    display: block;
    width: 100%;
    padding: 7px 8px;
    border: none;
    border-radius: 8px;
    background: transparent;
    text-align: left;
    font-family: inherit;
    font-size: var(--slax-fs-meta);
    line-height: 1.4;
    color: var(--slax-text-muted);
    cursor: pointer;

    &:hover {
      background: var(--slax-accent-bg);
      color: var(--slax-text);
    }

    &:focus-visible {
      outline: 2px solid var(--slax-accent);
      outline-offset: -2px;
    }
  }

  .level-3 button {
    padding-left: 22px;
    font-size: var(--slax-fs-aux);
  }

  .current button {
    color: var(--slax-accent);
    font-weight: 500;
  }
}

.article-info-pop-enter-from,
.article-info-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.article-info-pop-enter-active,
.article-info-pop-leave-active {
  transition:
    opacity var(--slax-dur-normal) var(--slax-ease-spring),
    transform var(--slax-dur-normal) var(--slax-ease-spring);
}

@media (prefers-reduced-motion: reduce) {
  .article-info-btn,
  .article-info-pop-enter-active,
  .article-info-pop-leave-active {
    transition: none;
  }

  .article-info-pop-enter-from,
  .article-info-pop-leave-to {
    transform: none;
  }
}

[data-slax-theme='eink'] .article-info-card {
  transform: none;
}
</style>