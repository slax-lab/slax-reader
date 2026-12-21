<template>
  <div class="default-layout">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { getPreferredLanguage, isSlaxReaderApp } from '~/utils/environment'

import { isClient } from '@commons/frontend-utils/is'
import { useUserStore } from '~/stores/user'

const userStore = useUserStore()
const recoveringSnapshotSession = useSnapshotSessionRecoveryPending()
const { locale } = useI18n()
const preferredLang = getPreferredLanguage()

const publicOverride = useState<string>('before-public-language')
if (!publicOverride.value && isSlaxReaderApp() && preferredLang && ['zh', 'en'].includes(preferredLang)) {
  void userStore.changeLocalLocale(preferredLang, true).catch(error => console.warn('[locale] native display failed', error))
} else if (!publicOverride.value && userStore.currentLocale !== locale.value) {
  void userStore.changeLocalLocale(userStore.currentLocale).catch(error => console.warn('[locale] display initialization failed', error))
}

if (isClient && !recoveringSnapshotSession.value) {
  userStore.checkAndRefreshUserToken()
}

// theme-color meta 跟随主题切换驱动浏览器 / iOS 状态栏 / Android 工具栏配色
// 三档值与 theme.tokens.css 内 --slax-bg 严格对位，PWA manifest 走 light 默认
const colorMode = useColorMode()
const themeColorMap: Record<string, string> = {
  light: '#faf8f2',
  dark: '#141210',
  eink: '#ffffff'
}

useHead({
  htmlAttrs: {
    lang: locale
  },
  meta: [
    {
      name: 'theme-color',
      content: computed(() => themeColorMap[colorMode.value] ?? themeColorMap.light)
    }
  ]
})

onMounted(() => {
  addChannelMessageHandler(chanelMessageHandler)
})

onUnmounted(() => {
  removeChannelMessageHandler(chanelMessageHandler)
})

const chanelMessageHandler = (name: keyof ChannelMessageData, data: Partial<ChannelMessageData>) => {
  if (name === 'refresh') {
    data[name]?.type === 'page' && window.location.reload()
  }
}
</script>

<style lang="scss" scoped>
.default-layout {
  --style: w-screen;
  // clip 不创建滚动容器，避免
  // 困住后代 sticky（hidden 会破坏吸顶）
  overflow-x: clip;
}
</style>
