import { type Ref, ref, watch } from 'vue'

// Per-account, per-browser preference for the Inbox Continue reading strip; mirrors useReadingHeatmapVisibility.
export const useContinueReadingVisibility = (accountKey: Readonly<Ref<string | null>>) => {
  const visible = ref(true)
  const storageKey = (key: string) => `slax-continue-reading-visible:${key}`

  const restore = () => {
    const key = accountKey.value
    if (import.meta.client) visible.value = !key || localStorage.getItem(storageKey(key)) !== '0'
  }
  watch(accountKey, restore, { immediate: true, flush: 'sync' })

  const setVisible = (value: boolean) => {
    if (!import.meta.client || !accountKey.value) return
    localStorage.setItem(storageKey(accountKey.value), value ? '1' : '0')
    visible.value = value
  }

  return { visible, setVisible, restore }
}
