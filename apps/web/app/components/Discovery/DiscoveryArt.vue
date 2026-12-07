<template>
  <span class="discovery-art" :style="color ? { background: color } : undefined" aria-hidden="true">
    <span v-if="mark" class="da-mark">{{ mark }}</span>
    <img v-if="src && usable" ref="image" :src="src" alt="" :loading="eager ? 'eager' : 'lazy'" decoding="async" @load="check" @error="usable = false" />
  </span>
</template>

<script setup lang="ts">
import { isUsableCover } from '~/utils/discovery'

const props = defineProps<{
  src?: string
  color?: string
  mark?: string
  eager?: boolean
}>()

// The colored mark stays underneath, so a failed or banner-shaped image falls back to it
const usable = ref(true)
const image = ref<HTMLImageElement>()
const check = () => {
  if (image.value && !isUsableCover(image.value)) usable.value = false
}

// A server-rendered image can finish loading or fail before its listeners are attached
onMounted(() => {
  if (image.value?.complete) check()
})

watch(
  () => props.src,
  () => {
    usable.value = true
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

img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
