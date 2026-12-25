<template>
  <section
    ref="carousel"
    class="featured"
    :aria-label="$t('page.discovery.front_label')"
    @pointerenter="onPointerEnter"
    @pointerleave="hovered = false"
    @focusin="onFocusIn"
    @focusout="keyboardFocus = false"
  >
    <div class="featured-stack">
      <article
        v-for="(article, index) in articles"
        :key="article.bookmark_uuid"
        class="featured-slide"
        :class="{ 'is-current': index === current }"
        :inert="index !== current"
        :aria-hidden="index !== current"
      >
        <slot :article="article" :placement="placement(index)" :position="Math.max(0, index - 1)" />
      </article>
    </div>
    <div v-if="articles.length > 1" class="featured-controls">
      <button
        v-for="(article, index) in articles"
        :key="article.bookmark_uuid"
        type="button"
        class="featured-position"
        :aria-label="$t('page.discovery.slide_label', { index: index + 1, total: articles.length, title: article.title || article.url })"
        :aria-current="index === current ? 'true' : undefined"
        @click="current = index"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import type { DiscoveryArticle } from '@slax-reader/contracts/collections'

const props = defineProps<{ articles: DiscoveryArticle[]; suspended: boolean }>()
const emit = defineEmits<{ view: [section: 'lead' | 'secondary'] }>()
const colorMode = useColorMode()
const intervalMs = 6000
const carousel = ref<HTMLElement>()
const current = ref(0)
const hovered = ref(false)
const keyboardFocus = ref(false)
const visible = ref(false)
const pageHidden = ref(true)
const reducedMotion = ref(false)
const manualOnly = computed(() => reducedMotion.value || colorMode.value === 'eink')
const placement = (index: number): 'lead' | 'secondary' => (index === 0 ? 'lead' : 'secondary')

function onPointerEnter(event: PointerEvent) {
  hovered.value = event.pointerType !== 'touch'
}

function onFocusIn(event: FocusEvent) {
  keyboardFocus.value = event.target instanceof HTMLElement && event.target.matches(':focus-visible')
}

// A rejected cover can promote a different article while the carousel is running.
watch(() => props.articles, (next, previous) => {
  const id = previous[current.value]?.bookmark_uuid
  current.value = Math.max(0, next.findIndex(article => article.bookmark_uuid === id))
})

onMounted(() => {
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const syncMotion = () => { reducedMotion.value = !!media?.matches }
  const syncPage = () => { pageHidden.value = document.hidden }
  syncMotion()
  syncPage()
  media?.addEventListener('change', syncMotion)
  document.addEventListener('visibilitychange', syncPage)

  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const entry of entries) visible.value = entry.isIntersecting
  }, { rootMargin: '0px 0px -20% 0px' })
  if (observer && carousel.value) observer.observe(carousel.value)
  else visible.value = true

  onBeforeUnmount(() => {
    observer?.disconnect()
    media?.removeEventListener('change', syncMotion)
    document.removeEventListener('visibilitychange', syncPage)
  })
})

watchEffect(onCleanup => {
  if (!visible.value || pageHidden.value || props.suspended) return
  const index = current.value
  emit('view', placement(index))
  const count = props.articles.length
  if (count < 2 || hovered.value || keyboardFocus.value || manualOnly.value) return
  const timer = window.setTimeout(() => { current.value = (index + 1) % count }, intervalMs)
  onCleanup(() => window.clearTimeout(timer))
})
</script>

<style lang="scss" scoped>
.featured {
  padding: 32px 0;
  border-bottom: 1px solid var(--slax-border);

  @media (max-width: 900px) {
    padding: 20px 0 24px;
  }

  &:has(.featured-controls) {
    padding-bottom: 12px;
  }
}

// Every slide contributes to the same grid row, so changing headlines never shifts the next section.
.featured-stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.featured-slide {
  grid-area: 1 / 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  visibility: hidden;
  opacity: 0;
  transition: opacity var(--slax-dur-normal) ease-out, visibility 0s var(--slax-dur-normal);

  &.is-current {
    visibility: visible;
    opacity: 1;
    transition-delay: 0s;
  }
}

.featured-controls {
  display: flex;
  margin-top: 16px;
}

.featured-position {
  display: grid;
  place-items: center start;
  width: 38px;
  height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;

  &:active {
    opacity: 0.65;
  }

  &:focus {
    outline: none;
  }

  &::before {
    content: '';
    width: 30px;
    height: 3px;
    border-radius: 2px;
    background: var(--slax-border-strong);
    transition: background-color var(--slax-dur-fast) ease-out;
  }

  &[aria-current]::before,
  &:focus-visible::before,
  &:active::before {
    background: var(--slax-accent);
  }

  &:focus-visible::before {
    height: 5px;
  }

  @media (hover: hover) and (forced-colors: none) {
    &:hover:not([aria-current])::before {
      background: color-mix(in srgb, var(--slax-accent) 70%, transparent);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .featured-slide,
  .featured-position::before {
    transition: none;
  }
}

@media (forced-colors: active) {
  .featured-position::before {
    background: ButtonText;
    forced-color-adjust: none;
  }
  .featured-position:hover::before,
  .featured-position[aria-current]::before {
    background: Highlight;
  }
  .featured-position:focus-visible {
    outline: 2px solid Highlight;
  }
}
</style>
