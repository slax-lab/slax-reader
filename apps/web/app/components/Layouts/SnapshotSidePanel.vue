<template>
  <!-- 遮罩：点击关闭，仅 H5 -->
  <div class="side-panel-overlay" :class="{ open: activeTab !== null }" @click="$emit('update:activeTab', null)" />

  <aside class="side-panel" :class="{ open: activeTab !== null, 'is-overlay': isOverlay, 'is-resizing': isDragging || isSheetDragging }" :style="panelStyle" :data-active-tab="activeTab">
    <!-- 桌面：宽度拖拽手柄 -->
    <div class="side-panel-resize" @pointerdown.prevent="startDrag" />
    <!-- 抓手：拖拽调高，仅 H5 -->
    <div class="side-panel-grab" @mousedown="startSheetDrag" @touchstart.prevent="startSheetDrag" />

    <div class="side-panel-body">
      <!-- 各 tab 常挂载，避免丢缓存 -->
      <div v-show="activeTab === 'ai'" class="panel-slot scrollbar-hide">
        <slot name="ai" />
      </div>
      <div v-show="activeTab === 'transcript'" class="panel-slot scrollbar-hide">
        <slot name="transcript" />
      </div>
      <div v-show="activeTab === 'chat'" class="panel-slot scrollbar-hide">
        <slot name="chat" />
      </div>
      <div v-show="activeTab === 'comment'" class="panel-slot scrollbar-hide">
        <slot name="comment" />
      </div>
    </div>

    <nav class="side-panel-tabs">
      <div class="side-panel-close-wrap" @mouseenter="hoverTips(true)" @mouseleave="hoverTips(false)">
        <button
          class="side-panel-close"
          :title="shortcut ? undefined : $t('common.operate.collapse')"
          :aria-label="shortcut ? `${$t('common.operate.collapse')} (${shortcut})` : $t('common.operate.collapse')"
          @click="closeClick"
        >
          <AppIcon name="snapshot.collapse" :size="16" />
        </button>
        <Transition name="close-tips">
          <div v-if="shortcut" v-show="tipsAppear" class="side-panel-close-tips">
            <span>{{ $t('common.operate.collapse') }} ({{ shortcut }})</span>
          </div>
        </Transition>
      </div>
      <button v-if="activeTab && !isH5" type="button" class="side-panel-mode" :title="modeLabel" :aria-label="modeLabel" @click="toggleOverlay">
        <AppIcon :name="isOverlay ? 'snapshot.dock' : 'snapshot.overlay'" :size="16" />
      </button>
      <div class="side-panel-tabs-group">
        <template v-for="(tab, idx) in tabs" :key="tab.id">
          <div v-if="idx > 0" class="panel-tab-sep" />
          <button
            class="side-panel-tab"
            :class="{ active: activeTab === tab.id }"
            :title="tab.label"
            :aria-label="tab.label"
            :aria-busy="loadingPanel === tab.id"
            :data-snapshot-panel="tab.id"
            @click="$emit('update:activeTab', activeTab === tab.id ? null : tab.id)"
          >
            <span class="tab-icon"><SnapshotPanelIcon :panel="tab.id" :name="tab.icon" :size="20" :loading="loadingPanel === tab.id" /></span>
          </button>
        </template>
      </div>
    </nav>
  </aside>
</template>

<script lang="ts" setup>
import AppIcon from '~/components/AppIcon.vue'
import SnapshotPanelIcon from '~/components/Snapshot/SnapshotPanelIcon.vue'

import { resolveSnapshotPanels, type SnapshotPanelId } from '~/components/Snapshot/panels'
import { useSnapshotLayout } from '~/composables/useSnapshotLayout'

// 多根组件，关 attr 继承防告警
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  activeTab: SnapshotPanelId | null
  keyboardAware?: boolean
  loadingPanel?: SnapshotPanelId | null
  // 展示的面板子集，不传则全部
  panels?: SnapshotPanelId[]
  // 收起快捷键文案，不传则不提示
  shortcut?: string
}>()

const emit = defineEmits<{
  'update:activeTab': [tab: SnapshotPanelId | null]
}>()

const { panelWidth, isDragging, startDrag, isH5, isOverlay, toggleOverlay } = useSnapshotLayout()
const { t } = useI18n()
const modeLabel = computed(() => isOverlay.value ? t('common.operate.dock_panel') : t('common.operate.overlay_panel'))

const tabs = computed(() => resolveSnapshotPanels(props.panels, t))

// 悬停 500ms 才出，避免划过就闪
const TIPS_DELAY = 500
const tipsAppear = ref(false)
const isTipsHover = ref(false)
let tipsTimer: ReturnType<typeof setTimeout> | null = null

const clearTipsTimer = () => {
  if (tipsTimer) {
    clearTimeout(tipsTimer)
    tipsTimer = null
  }
}

const hoverTips = (state: boolean) => {
  isTipsHover.value = state
  clearTipsTimer()

  if (!state) {
    tipsAppear.value = false
    return
  }

  tipsTimer = setTimeout(() => {
    if (isTipsHover.value) tipsAppear.value = true
  }, TIPS_DELAY)
}

// 收起后收不到 mouseleave，需手动灭
const closeClick = () => {
  hoverTips(false)
  emit('update:activeTab', null)
}

onBeforeUnmount(clearTipsTimer)

// 宽度内联，高度交给 CSS
// 抓手下拉跟手，松手按阈值收起
const dragOffset = ref(0)
const isSheetDragging = ref(false)
const viewportHeight = ref(0)
const keyboardInset = ref(0)
const updateKeyboardViewport = () => {
  const viewport = window.visualViewport
  viewportHeight.value = viewport?.height ?? window.innerHeight
  keyboardInset.value = Math.max(0, window.innerHeight - viewportHeight.value - (viewport?.offsetTop ?? 0))
}
onMounted(() => {
  // PDF metadata arrives after hydration; start observing when its reader is ready.
  watch(() => props.keyboardAware, (enabled, _, onCleanup) => {
    viewportHeight.value = 0
    keyboardInset.value = 0
    if (!enabled) return
    updateKeyboardViewport()
    window.visualViewport?.addEventListener('resize', updateKeyboardViewport)
    window.visualViewport?.addEventListener('scroll', updateKeyboardViewport)
    onCleanup(() => {
      window.visualViewport?.removeEventListener('resize', updateKeyboardViewport)
      window.visualViewport?.removeEventListener('scroll', updateKeyboardViewport)
    })
  }, { immediate: true })
})
const panelStyle = computed(() => ({
  ...(props.keyboardAware && isH5.value && viewportHeight.value ? { bottom: keyboardInset.value + 'px', maxHeight: viewportHeight.value * .9 + 'px', minHeight: viewportHeight.value * .4 + 'px' } : {}),
  width: panelWidth.value + 'px',
  // 下拉时接管 transform，松手交还 CSS
  ...(isSheetDragging.value ? { transform: `translateY(${dragOffset.value}px)` } : {})
}))

// 下拉超过该位移即收起，阈值偏小
const DISMISS_THRESHOLD = 40

let dragStartY = 0

const onSheetMove = (e: MouseEvent | TouchEvent) => {
  const y = 'touches' in e ? e.touches[0]!.clientY : e.clientY
  // 只向下跟手
  dragOffset.value = Math.max(0, y - dragStartY)
  if (e.cancelable) e.preventDefault()
}

const onSheetUp = () => {
  window.removeEventListener('mousemove', onSheetMove)
  window.removeEventListener('mouseup', onSheetUp)
  window.removeEventListener('touchmove', onSheetMove)
  window.removeEventListener('touchend', onSheetUp)
  if (!isSheetDragging.value) return
  const shouldDismiss = dragOffset.value > DISMISS_THRESHOLD
  // 交还 CSS 过渡：收起或回弹
  isSheetDragging.value = false
  dragOffset.value = 0
  if (shouldDismiss) emit('update:activeTab', null)
}

const startSheetDrag = (e: MouseEvent | TouchEvent) => {
  if (!isH5.value) return // 桌面兜底
  dragStartY = 'touches' in e ? e.touches[0]!.clientY : e.clientY
  dragOffset.value = 0
  isSheetDragging.value = true
  window.addEventListener('mousemove', onSheetMove)
  window.addEventListener('mouseup', onSheetUp)
  window.addEventListener('touchmove', onSheetMove, { passive: false })
  window.addEventListener('touchend', onSheetUp)
}

onBeforeUnmount(onSheetUp) // 兜底解绑

// 转小屏自动收起
watch(isH5, h5 => {
  if (h5 && props.activeTab !== null) emit('update:activeTab', null)
})
</script>

<style lang="scss" scoped>
.side-panel {
  --style: fixed right-0 bottom-0 z-30 flex;
  top: var(--slax-header-h-snapshot);
  min-width: var(--slax-side-panel-min-w);
  max-width: var(--slax-side-panel-max-w);
  transform: translateX(100%);
  transition: transform 0.3s var(--slax-ease-spring);
  // 底色用 --bg，对齐 demo
  background: var(--slax-bg);
  border-left: 1px solid var(--slax-border);

  &.open {
    transform: translateX(0);
  }

  &.is-overlay {
    max-width: none;
    &.open { box-shadow: var(--slax-shadow-warm); }
  }

  &.is-resizing {
    transition: none;
  }
}

.side-panel-resize {
  touch-action: none;
  position: absolute;
  left: -4px;
  top: 0;
  bottom: 0;
  width: 12px;
  cursor: col-resize;
  z-index: 10;

  &::after {
    content: '';
    position: absolute;
    left: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: 2px;
    height: 32px;
    background: var(--slax-border);
    border-radius: 1px;
    opacity: 1;
    transition: background 0.15s;
  }

  &:hover::after {
    background: var(--slax-text-light);
  }
}

.side-panel-body {
  --style: flex-1 overflow-hidden flex flex-col;
}

.panel-slot {
  --style: h-full overflow-y-auto;
  // 锁滚动链，不带动外部详情页
  overscroll-behavior: contain;
}

.side-panel-tabs {
  width: 44px;
  flex-shrink: 0;
  border-left: 1px solid var(--slax-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6px 0;
  height: 100%;
  position: relative;
  // 不设底色，透出面板底色
}

.side-panel-close-wrap {
  position: relative;
  display: flex;
}

.side-panel-close,
.side-panel-mode {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: none;
  background: transparent;
  cursor: pointer;
  // 等价还原切图的 #333 @ .58
  color: var(--slax-text);

  svg {
    display: block;
    width: 16px;
    height: 16px;
    opacity: 0.58;
    transition: opacity 0.15s;
  }

  &:hover svg {
    opacity: 0.82;
  }

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: -4px;
  }
}

// 照搬扩展端 TextTips，颜色换主题 token
.side-panel-close-tips {
  position: absolute;
  right: 0;
  top: 100%;
  margin-top: 8px;
  padding: 4px 6px 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--slax-surface-solid);
  border: 1px solid var(--slax-border);
  border-radius: 4px;
  box-shadow: var(--slax-shadow-modal);
  pointer-events: none;
  z-index: 10;

  span {
    font-size: 12px;
    line-height: 17px;
    color: var(--slax-text-muted);
    white-space: nowrap;
  }
}

.close-tips-enter-active,
.close-tips-leave-active {
  transition: opacity 0.2s;
}

.close-tips-enter-from,
.close-tips-leave-to {
  opacity: 0;
}

.side-panel-tabs-group {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
}

@media (min-width: 769px) and (max-height: 440px) {
  .side-panel-tabs {
    overflow-y: auto;
    > * { flex-shrink: 0; }
  }

  .side-panel-tabs-group {
    position: static;
    transform: none;
    margin: auto 0;
  }
}

.side-panel-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--slax-text-light);
  transition: color 0.15s;

  &:hover {
    color: var(--slax-text);
  }

  &.active {
    color: var(--slax-accent);
    background: var(--slax-accent-bg);
  }

  .tab-icon {
    width: 20px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;

    :deep(svg) {
      width: 20px;
      height: 20px;
    }
  }
}

.panel-tab-sep {
  width: 20px;
  height: 1px;
  background: var(--slax-border);
}

// 遮罩+抓手：桌面隐藏
.side-panel-overlay {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.4);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
}

.side-panel-grab {
  display: none;
}

// H5：底部上滑 sheet
@media (max-width: 768px) {
  .side-panel-overlay.open {
    display: block;
  }

  .side-panel {
    top: auto;
    bottom: 0;
    left: 0;
    right: 0;
    width: 100vw !important;
    max-width: 100vw;
    min-width: 0;
    // 高度随内容，CSS 约束
    max-height: 90vh;
    min-height: 40vh;
    transform: translateY(100%);
    z-index: 45; // 介于底栏与 topbar
    border-left: none;
    border-top: 1px solid var(--slax-border);
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -8px 32px rgba(0, 0, 0, 0.18);
  }

  .side-panel.open {
    transform: translateY(0);
  }

  // 抓手视觉条
  .side-panel::before {
    content: '';
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    width: 36px;
    height: 4px;
    border-radius: 2px;
    background: var(--slax-text-light);
    opacity: 0.4;
    pointer-events: none;
    z-index: 3;
  }

  .side-panel-grab {
    display: block;
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 24px;
    cursor: grab;
    touch-action: none;
    z-index: 2;
  }

  .side-panel-resize {
    display: none; // 关宽度拖拽
  }

  .side-panel-tabs {
    display: none; // 改由底栏触发
  }

  .side-panel-body {
    padding-top: 20px; // 让出抓手空间
    border-left: none;
  }
}
</style>
