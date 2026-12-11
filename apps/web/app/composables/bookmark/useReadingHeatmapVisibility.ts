import { type Ref, ref, watch } from 'vue'

export const useReadingHeatmapVisibility = (accountKey: Readonly<Ref<string | null>>) => {
  const visible = ref(true)
  const storageKey = (key: string) => `slax-reading-heatmap-visible:${key}`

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
