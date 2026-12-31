import { computed, onMounted, onUnmounted, ref } from 'vue'

import { DOCKED_MAX_WIDTH, PANEL_MIN_WIDTH, readPanelLayout, savePanelLayout } from './useSidePanelPreference'

type LayoutMode = 'free' | 'push' | 'push-soft' | 'h5'

// Shared by the reader layout, the panel and the floating controls.
const layout = ref<ReturnType<typeof readPanelLayout>>({ overlay: false, dockedWidth: 440 })
let restored = false
const panelOpen = ref(false)
const dragWidth = ref<number>()
const isDragging = computed(() => dragWidth.value !== undefined)

/**
 * 三档桌面布局 + H5 检测 + SidePanel 拖拽。
 * --slax-push-amount 写完整推距（不预先折半），CSS 消费方用 * -0.5 做中心点修正。
 */
export function useSnapshotLayout() {
  const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1200)

  if (import.meta.client) {
    const onResize = () => {
      windowWidth.value = window.innerWidth
    }
    onMounted(() => {
      if (!restored) {
        layout.value = readPanelLayout()
        restored = true
      }
      window.addEventListener('resize', onResize)
    })
    onUnmounted(() => window.removeEventListener('resize', onResize))
  }

  const contentW = 820
  const contentMinW = 640

  const isH5 = computed(() => windowWidth.value <= 768)
  const isOverlay = computed(() => !isH5.value && layout.value.overlay)
  const maxWidth = computed(() => isOverlay.value ? windowWidth.value - 64 : DOCKED_MAX_WIDTH)
  const panelWidth = computed(() => {
    const preferred = isOverlay.value ? layout.value.overlayWidth : layout.value.dockedWidth
    return Math.min(dragWidth.value ?? preferred ?? layout.value.dockedWidth, maxWidth.value)
  })
  const uncoveredWidth = computed(() => windowWidth.value - (isOverlay.value && panelOpen.value ? panelWidth.value : 0))
  const toggleOverlay = () => {
    if (isH5.value || isDragging.value) return
    layout.value.overlayWidth ??= layout.value.dockedWidth
    layout.value.overlay = !layout.value.overlay
    savePanelLayout(layout.value)
  }

  const layoutMode = computed((): LayoutMode => {
    if (isH5.value) return 'h5'
    if (!panelOpen.value || isOverlay.value) return 'free'
    const vw = windowWidth.value
    const pw = panelWidth.value
    if (vw >= contentW + 2 * pw + 80) return 'free'
    if (vw > contentMinW + pw) return 'push'
    return 'push-soft'
  })

  const pushAmount = computed((): number => {
    if (!panelOpen.value || isH5.value) return 0
    const vw = windowWidth.value
    const pw = panelWidth.value
    if (layoutMode.value === 'free') return 0
    if (layoutMode.value === 'push') return pw
    return Math.max(0, Math.min(vw - contentMinW, pw))
  })

  let cancelDrag: (() => void) | undefined
  onUnmounted(() => cancelDrag?.())
  const startDrag = (event: PointerEvent) => {
    if (isH5.value || isDragging.value || event.button !== 0) return
    const { style } = document.body
    const { userSelect, cursor } = style
    style.userSelect = 'none'
    style.cursor = 'col-resize'
    dragWidth.value = panelWidth.value
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return
      dragWidth.value = Math.max(PANEL_MIN_WIDTH, Math.min(maxWidth.value, windowWidth.value - ev.clientX))
    }
    const cancel = () => {
      dragWidth.value = undefined
      cancelDrag = undefined
      style.userSelect = userSelect
      style.cursor = cursor
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('resize', cancel)
    }
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return
      const width = panelWidth.value
      cancel()
      if (width === panelWidth.value || isH5.value || !panelOpen.value) return
      layout.value[isOverlay.value ? 'overlayWidth' : 'dockedWidth'] = width
      savePanelLayout(layout.value)
    }
    cancelDrag = cancel
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
  }

  return {
    panelWidth,
    isOverlay,
    toggleOverlay,
    uncoveredWidth,
    panelOpen,
    isH5,
    layoutMode,
    pushAmount,
    isDragging,
    startDrag
  }
}
