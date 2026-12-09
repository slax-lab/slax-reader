<template>
  <span class="discovery-avatar" :style="{ background: discoveryCoverColor(collection.code) }" aria-hidden="true">
    <img v-if="collection.avatar && usable" ref="image" :src="collection.avatar" alt="" decoding="async" referrerpolicy="no-referrer" @error="usable = false" />
    <template v-else>{{ discoveryMark(collection.name) }}</template>
  </span>
</template>

<script setup lang="ts">
import { discoveryCoverColor, discoveryMark } from '~/utils/discovery'

import type { DiscoveryCollection } from '@slax-reader/contracts/collections'

const props = defineProps<{ collection: Pick<DiscoveryCollection, 'code' | 'name' | 'avatar'> }>()

// The Collection's avatar, as in the Inbox; its color and first character stand in while it is missing or broken. The
// image host rejects foreign referers, such as a local or preview origin, and accepts requests without one.
const usable = ref(true)
const image = ref<HTMLImageElement>()
onMounted(() => {
  if (image.value?.complete && image.value.naturalWidth === 0) usable.value = false
})
watch(
  () => props.collection.avatar,
  () => {
    usable.value = true
  }
)
</script>

<style lang="scss" scoped>
.discovery-avatar {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  overflow: hidden;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
</style>
