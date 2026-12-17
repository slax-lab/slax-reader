<template>
  <Teleport to="body">
    <div ref="host" class="translation-selection-menu" @pointerdown.prevent />
  </Teleport>
</template>

<script setup lang="ts">
import type { DwebArticleSelection } from './DwebArticleSelection'
import { ArticleSelectionMenusElement } from './modal'
import { MenuType } from './type'
import { copyText } from '@commons/frontend-utils/string'
import { useEventListener } from '@vueuse/core'
import type { QuoteData } from '~/components/Chat/type'
import Toast, { ToastType } from '~/components/Toast'

type Annotation = ReturnType<DwebArticleSelection['describeTranslationSelection']>
const props = defineProps<{ container: HTMLElement; allowChatbot: boolean; resolveAnnotation?: (range: Range) => Annotation }>()
const emit = defineEmits<{ quote: [data: QuoteData] }>()
const { t } = useI18n()
const host = useTemplateRef<HTMLElement>('host')

let menu: InstanceType<typeof ArticleSelectionMenusElement> | undefined
let draft: { range: Range; text: string; annotation?: Annotation } | undefined
let menuKind = ''
let selectionTimer: ReturnType<typeof setTimeout> | undefined
let mouseDown = false

function selectedRange() {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  if (props.container.contains(range.commonAncestorContainer)) return { selection, range }
}

function dismiss() {
  draft = undefined
  menu?.remove()
  menu = undefined
  menuKind = ''
}

function placeMenu() {
  if (!host.value || !draft) return
  const viewport = window.visualViewport
  const inset = 8
  const left = (viewport?.offsetLeft ?? 0) + inset
  const right = left + (viewport?.width ?? window.innerWidth) - inset * 2
  const headerBottom = document.querySelector('.snapshot-topbar')?.getBoundingClientRect().bottom ?? 0
  const top = Math.max(headerBottom, viewport?.offsetTop ?? 0) + inset
  const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - inset
  const line = Array.from(draft.range.getClientRects()).find(rect => rect.width > 0 && rect.bottom > top && rect.top < bottom)
  host.value.style.visibility = line ? 'visible' : 'hidden'
  if (!line) return

  const { width, height } = host.value.getBoundingClientRect()
  const x = line.left + (line.width - width) / 2
  const above = line.top - height - inset
  const y = above >= top ? above : line.bottom + inset
  host.value.style.left = `${Math.max(left, Math.min(x, right - width))}px`
  host.value.style.top = `${Math.max(top, Math.min(y, bottom - height))}px`
}

async function onAction(event: Event) {
  const [type] = (event as CustomEvent<[MenuType]>).detail
  if (!draft) return
  const current = selectedRange()
  const text = current?.selection.toString() ?? draft.text
  const annotation = draft.annotation
  dismiss()
  current?.selection.removeAllRanges()

  if (type === MenuType.Chatbot && props.allowChatbot) {
    emit('quote', { source: {}, data: [{ type: 'text', content: text }] })
  } else if (type === MenuType.Copy) {
    try {
      await copyText(text)
      Toast.showToast({ text: t('common.tips.copy_content_success'), type: ToastType.Success })
    } catch {
      Toast.showToast({ text: t('common.tips.operate_failed'), type: ToastType.Error })
    }
  } else if (type === MenuType.Stroke || type === MenuType.Stroke_Delete || type === MenuType.Comment) {
    annotation?.run(type)
  }
}

function readSelection() {
  if (mouseDown || !host.value) return
  const current = selectedRange()
  // The browser serializes the rendered selection, including line breaks between blocks and languages.
  const text = current?.selection.toString()
  if (!current || !text?.trim()) {
    dismiss()
    return
  }

  const annotation = props.resolveAnnotation?.(current.range)
  const kind = annotation ? `source:${annotation.isStroked}:${annotation.hideComment}` : 'translation'
  if (menu && menuKind !== kind) dismiss()
  draft = { range: current.range.cloneRange(), text, annotation }
  if (!menu) {
    menuKind = kind
    menu = new ArticleSelectionMenusElement({
      allowAction: !!annotation,
      allowChatbot: props.allowChatbot,
      isStroked: annotation?.isStroked,
      hideComment: annotation?.hideComment
    })
    menu.classList.add('translation-selection-actions')
    menu.addEventListener('action', onAction)
    menu.addEventListener('noAction', dismiss)
    host.value.appendChild(menu)
  }
  placeMenu()
}

function scheduleSelection() {
  clearTimeout(selectionTimer)
  selectionTimer = setTimeout(readSelection, 100)
}

useEventListener(document, 'selectionchange', () => {
  if (menu) readSelection()
  else scheduleSelection()
})
useEventListener(document, 'pointerdown', event => {
  if (host.value && event.composedPath().includes(host.value)) return
  mouseDown = event.pointerType === 'mouse' && props.container.contains(event.target as Node)
  clearTimeout(selectionTimer)
  dismiss()
})
function finishPointer(event: PointerEvent) {
  const wasDown = mouseDown
  mouseDown = false
  if (wasDown || props.container.contains(event.target as Node)) scheduleSelection()
}
useEventListener(document, 'pointerup', finishPointer)
useEventListener(document, 'pointercancel', finishPointer)
useEventListener(document, 'keydown', event => {
  if (event.key !== 'Escape' || !menu) return
  dismiss()
  selectedRange()?.selection.removeAllRanges()
})
useEventListener(window, 'scroll', placeMenu, { capture: true, passive: true })
useEventListener(window, 'resize', placeMenu)
useEventListener(window.visualViewport, 'resize', placeMenu)
useEventListener(window.visualViewport, 'scroll', placeMenu)

const stopObserving = watchEffect(onCleanup => {
  if (!host.value) return
  const observer = new ResizeObserver(placeMenu)
  observer.observe(host.value)
  onCleanup(() => observer.disconnect())
})
onBeforeUnmount(() => {
  stopObserving()
  clearTimeout(selectionTimer)
  dismiss()
  selectedRange()?.selection.removeAllRanges()
})
</script>

<style scoped>
.translation-selection-menu {
  position: fixed;
  z-index: 999;
  width: max-content;
  visibility: hidden;
}

:global([data-slax-theme='eink'] .translation-selection-menu) {
  --slax-selection-menu-shadow: none;
}
</style>
