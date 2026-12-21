<template>
  <button type="button" class="public-language" :aria-label="label" :title="label" @click="changeLanguage">
    <span :lang="target">{{ target === 'en' ? 'English' : '简体中文' }}</span>
  </button>
</template>

<script setup lang="ts">
import { localizedPath, PUBLIC_LANGUAGE_COOKIE } from '~/utils/publicLanguage'

const route = useRoute()
const { locale } = useI18n()
const target = computed(() => locale.value === 'zh' ? 'en' : 'zh')
const label = computed(() => target.value === 'en' ? '切换至 English' : 'Switch to 简体中文')
const preference = useCookie(PUBLIC_LANGUAGE_COOKIE, { maxAge: 31536000, sameSite: 'lax', path: '/' })
const position = useState<number | null>('language-switch-scroll', () => null)

async function changeLanguage() {
  position.value = window.scrollY
  preference.value = target.value
  await navigateTo(localizedPath(route.fullPath, target.value))
}

onMounted(() => {
  if (position.value == null) return
  const y = position.value
  position.value = null
  onNuxtReady(() => requestAnimationFrame(() => window.scrollTo(0, y)))
})
</script>

<style scoped>
.public-language {
  min-height: 36px;
  padding: 0 6px;
  border-radius: var(--slax-radius-sm);
  color: var(--slax-text);
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}
.public-language:hover, .public-language:active { color: var(--slax-accent); }
.public-language:focus-visible { outline: 2px solid var(--slax-accent); }
</style>
