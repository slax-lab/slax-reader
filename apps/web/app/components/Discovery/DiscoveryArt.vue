<template>
  <span class="discovery-art" :style="color && !showCover ? { background: color } : undefined" aria-hidden="true">
    <span v-if="placeholder && !ready" ref="placeholderLayer" class="da-placeholder" :class="{ 'is-visible': placeholderVisible }"></span>
    <span v-if="!showCover && avatarUsable && avatar" class="da-mark"><img class="da-avatar" :src="avatar" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="avatarUsable = false" /></span>
    <span v-else-if="!showCover && mark" class="da-mark">{{ mark }}</span>
    <img v-if="showCover" ref="image" :class="{ 'is-ready': ready }" :src="src" alt="" :loading="eager ? 'eager' : 'lazy'" decoding="async" @load="check" @error="fail" />
  </span>
</template>

<script setup lang="ts">
import { isUsableCover } from '~/utils/discovery'

import { useElementVisibility } from '@vueuse/core'

const props = defineProps<{
  src?: string
  color?: string
  mark?: string
  /** The Collection's avatar, shown on its color when the article has no usable cover. */
  avatar?: string
  eager?: boolean
  placeholder?: boolean
}>()

/** Reports a cover that failed to load or is not usable, so the page can lay the article out without it. */
const emit = defineEmits<{ unusable: [] }>()

// The cover stays hidden until it loads in a usable size and shape, so a site icon or banner never flashes up stretched
const usable = ref(true)
const ready = ref(false)
const avatarUsable = ref(true)
const image = ref<HTMLImageElement>()
const placeholderLayer = ref<HTMLElement>()
const placeholderVisible = props.placeholder && typeof IntersectionObserver === 'function' && useElementVisibility(placeholderLayer)
const showCover = computed(() => !!props.src && usable.value)

const fail = () => {
  usable.value = false
  emit('unusable')
}
const check = () => {
  if (!image.value) return
  if (isUsableCover(image.value)) ready.value = true
  else fail()
}

// A server-rendered image can finish loading or fail before its listeners are attached
onMounted(() => {
  if (image.value?.complete) check()
})

watch(
  () => props.src,
  () => {
    usable.value = true
    ready.value = false
  }
)
watch(
  () => props.avatar,
  () => {
    avatarUsable.value = true
  }
)
</script>

<style lang="scss" scoped>
.discovery-art {
  position: absolute;
  inset: 0;
  display: block;
  overflow: hidden;
}

.da-placeholder {
  position: absolute;
  inset: 0;
  background: var(--slax-discovery-placeholder);

  @media (hover: hover) {
    &:hover {
      background: color-mix(in srgb, var(--slax-discovery-placeholder) 92%, var(--slax-discovery-cover-text));
    }
  }

  @media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
    html:not([data-slax-theme='eink']) &.is-visible::after {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--slax-discovery-cover-2);
      animation: cover-pulse 2.4s ease-in-out var(--discovery-pulse-delay, 0s) infinite;
    }
  }
}

@keyframes cover-pulse {
  0%, 100% {
    opacity: 0;
  }

  50% {
    opacity: 0.65;
  }
}

.da-mark {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: color-mix(in srgb, var(--slax-discovery-cover-text) 28%, transparent);
  font-family: var(--slax-font-serif);
  font-size: var(--discovery-art-mark-size, 64px);
  line-height: 1;
}

.da-avatar {
  width: var(--discovery-art-mark-size, 64px);
  height: var(--discovery-art-mark-size, 64px);
  border-radius: 22%;
  object-fit: cover;
  box-shadow: var(--slax-shadow-sm);
}

img:not(.da-avatar) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity var(--slax-dur-normal) ease;

  &.is-ready {
    opacity: 1;
  }
}
</style>
