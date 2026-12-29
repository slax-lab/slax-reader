<template>
  <button type="button" class="public-language" :class="{ 'with-icon': withIcon }" :aria-label="label" :title="label" @click="changeLanguage">
    <svg v-if="withIcon" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
      <circle cx="12" cy="12" r="9.25" />
      <ellipse cx="12" cy="12" rx="3.75" ry="9.25" />
      <path d="M2.75 12h18.5" />
    </svg>
    <span :lang="target">{{ target === 'en' ? 'English' : '简体中文' }}</span>
  </button>
</template>

<script setup lang="ts">
import { localizedPath, PUBLIC_LANGUAGE_COOKIE } from '~/utils/publicLanguage'

defineProps<{ withIcon?: boolean }>()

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
.with-icon {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--slax-text-muted);
}
.public-language:not(.with-icon):hover, .public-language:active { color: var(--slax-accent); }
.public-language:not(.with-icon):focus-visible { outline: 2px solid var(--slax-accent); }
@media (hover: hover) {
  .public-language.with-icon:hover {
    background: var(--slax-accent-bg);
    color: var(--slax-accent);
  }
}
.public-language.with-icon:active { background: var(--slax-border-strong); }
.public-language.with-icon:focus-visible {
  outline: none;
  color: var(--slax-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}
@media (forced-colors: active) {
  .public-language.with-icon:focus-visible { color: Highlight; }
}
</style>
