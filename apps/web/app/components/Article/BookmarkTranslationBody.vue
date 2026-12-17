<template>
  <div ref="body" class="html-text bookmark-translation-body" @click="onMarkClick" @keydown="onMarkKey" />
</template>

<script setup lang="ts">
import { isNewsletterBookmarkTarget } from '~/utils/bookmarkSource'

import { BLANK_FLAG_CLASS, BlankMarkProcessor } from './processors/blank-mark.processor'
import { ClassIsolationProcessor } from './processors/class-isolation.processor'
import { PRELINE_FLAG_CLASS, PreLineProcessor } from './processors/preline.processor'
import { observeTableLayout } from './processors/table-layout.processor'
import { clearTranslationHighlights, projectTranslationHighlights, translationHighlightNodes } from './Selection/translationHighlights'
import {
  type BookmarkTranslationUnit,
  parseSnapshotTranslation,
  type SnapshotTranslationSource,
  snapshotTranslationSource,
  snapshotTranslationTargets
} from '@slax-reader/contracts/bookmark-translation'

const props = defineProps<{
  html: string
  language: string
  units: ReadonlyMap<string, BookmarkTranslationUnit>
  targetUrl: string
  visible: boolean
  bilingual: boolean
  originalProse?: HTMLElement
  highlightLabel?: string
}>()
const emit = defineEmits<{ matched: [count: number]; openMark: [id: string] }>()
const body = ref<HTMLElement>()
const idPrefix = `translation-${useId()}-`
const presentationFlags = `template.${PRELINE_FLAG_CLASS}, template.${BLANK_FLAG_CLASS}`
type Target = { node: Element; source: SnapshotTranslationSource<Element>; applied?: string; sourceCopy?: HTMLElement }
const targets = new Map<string, Target[]>()
const originalChildren = new Map<Target, ChildNode[]>()
const sourceText = new WeakMap<Element, string>()
const highlightProjection = { rows: new WeakMap<Element, string>(), marks: new WeakMap<Element, string>() }
let held: DocumentFragment | undefined
let stopTableLayout: (() => void) | undefined
let highlightTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => stopTableLayout?.())
onScopeDispose(() => clearTimeout(highlightTimer))

watch([body, () => props.html], ([root, html]) => {
  if (!root) return
  const template = document.createElement('template')
  template.innerHTML = html
  held = template.content
  const inertDocument = held.ownerDocument
  const container = inertDocument.createElement('div')
  const prose = inertDocument.createElement('div')
  prose.className = 'html-text'
  container.appendChild(prose)
  prose.appendChild(held)
  root.replaceChildren()
  targets.clear()
  originalChildren.clear()
  prose.querySelectorAll(`script, ${presentationFlags}`).forEach(node => node.remove())
  new ClassIsolationProcessor().process({ container })
  const ids = new Set<string>()
  for (const node of prose.querySelectorAll('[id]')) {
    ids.add(node.id)
    node.id = idPrefix + node.id
  }
  for (const anchor of prose.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = anchor.getAttribute('href')!
    if (href.startsWith('#')) {
      if (ids.has(href.slice(1))) anchor.setAttribute('href', `#${idPrefix}${href.slice(1)}`)
      continue
    }
    if (!URL.canParse(href, props.targetUrl)) {
      anchor.removeAttribute('href')
      continue
    }
    const url = new URL(href, props.targetUrl)
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) {
      anchor.removeAttribute('href')
      continue
    }
    anchor.href = url.href
    anchor.target = '_blank'
    anchor.rel = 'noopener noreferrer'
  }
  for (const node of snapshotTranslationTargets(prose)) {
    sourceText.set(node, node.textContent ?? '')
    const source = snapshotTranslationSource(node)
    if (!source) continue
    const sameSource = targets.get(source.source)
    if (sameSource) sameSource.push({ node, source })
    else targets.set(source.source, [{ node, source }])
  }
  // Match the original text before adding reader-owned presentation markers.
  new BlankMarkProcessor().process({ container })
  new PreLineProcessor().process({ container })
  for (const child of Array.from(prose.childNodes)) held.appendChild(child)
  apply()
  display()
}, { flush: 'post' })

watch(() => props.units, apply, { flush: 'post' })
watch(() => props.visible, display, { flush: 'post' })
watch(() => props.bilingual, () => {
  if (!props.bilingual) {
    if (body.value) clearTranslationHighlights(body.value, highlightProjection.marks)
    if (held) clearTranslationHighlights(held, highlightProjection.marks)
    highlightProjection.rows = new WeakMap()
  }
  for (const matches of targets.values()) for (const target of matches) showSource(target)
  refreshHighlights()
}, { flush: 'post' })

watch([() => props.originalProse, () => props.visible && props.bilingual], ([original, active], _, onCleanup) => {
  if (!original || !active) return
  const observer = new MutationObserver(refreshHighlights)
  observer.observe(original, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-uuid', 'class'] })
  onCleanup(() => observer.disconnect())
  refreshHighlights()
}, { flush: 'post', immediate: true })

function refreshHighlights() {
  if (!body.value || !props.originalProse || !props.visible || !props.bilingual || !props.highlightLabel) return
  projectTranslationHighlights(props.originalProse, body.value, sourceText, highlightProjection, props.highlightLabel)
}

function clickedMarkId(event: Event) {
  const target = event.target
  if (!props.bilingual || !(target instanceof Element)) return
  const mark = target.closest('[data-translation-mark]')
  if (mark) return highlightProjection.marks.get(mark)
}

function onMarkClick(event: MouseEvent) {
  const id = clickedMarkId(event)
  if (!id) return
  event.preventDefault()
  if (window.getSelection()?.isCollapsed !== false) emit('openMark', id)
}

function onMarkKey(event: KeyboardEvent) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  const id = clickedMarkId(event)
  if (!id) return
  event.preventDefault()
  emit('openMark', id)
}

let flashed: HTMLElement[] = []
function revealMark(id: string) {
  if (!props.visible || !props.bilingual || !body.value) return false
  const marks = translationHighlightNodes(body.value, id, highlightProjection.marks)
  if (!marks.length) return false
  clearTimeout(highlightTimer)
  for (const mark of flashed) mark.classList.remove('is-current')
  flashed = marks
  marks[0]!.scrollIntoView({ behavior: 'instant', block: 'center' })
  for (const mark of marks) mark.classList.add('is-current')
  highlightTimer = setTimeout(() => {
    for (const mark of marks) mark.classList.remove('is-current')
    flashed = []
  }, 1600)
  return true
}

defineExpose({ sourceText: (node: Element) => sourceText.get(node), revealMark })

function showSource(target: Target) {
  if (!target.sourceCopy) return
  if (props.bilingual) target.node.insertBefore(target.sourceCopy, target.node.firstChild)
  else target.sourceCopy.remove()
}

function display() {
  const root = body.value
  if (!root || !held) return
  stopTableLayout?.()
  stopTableLayout = undefined
  if (props.visible) {
    root.appendChild(held)
    stopTableLayout = observeTableLayout(root, isNewsletterBookmarkTarget(props.targetUrl))
    refreshHighlights()
  } else {
    for (const child of Array.from(root.childNodes)) held.appendChild(child)
  }
}

function apply() {
  // A matched paragraph may keep the source DOM when the model echoed it exactly.
  const matched = new Map<Target, boolean>()
  for (const unit of props.units.values()) {
    // Match content as well as its occurrence, so one parser repair cannot shift later paragraphs.
    const target = targets.get(unit.source)?.[unit.occurrence]
    if (!target) continue
    if (unit.text === target.source.source) {
      matched.set(target, false)
      continue
    }
    if (target.applied === unit.text) {
      matched.set(target, true)
      continue
    }
    const tokens = parseSnapshotTranslation(target.source, unit.text)
    if (!tokens) continue
    const flags = Array.from(target.node.children).filter(child => child.matches(presentationFlags))
    if (!target.sourceCopy) {
      clearTranslationHighlights(target.node, highlightProjection.marks)
      highlightProjection.rows.delete(target.node)
      const sourceCopy = document.createElement('span')
      sourceCopy.className = 'translation-source'
      const children = Array.from(target.node.childNodes)
      originalChildren.set(target, children)
      for (const child of children) {
        if (!(child instanceof Element && child.matches(presentationFlags))) sourceCopy.appendChild(child.cloneNode(true))
      }
      for (const node of sourceCopy.querySelectorAll('[id]')) node.removeAttribute('id')
      target.sourceCopy = sourceCopy
    }
    const translation = document.createElement('span')
    translation.dataset.translationText = ''
    translation.lang = props.language
    const parents: Element[] = [translation]
    for (const token of tokens) {
      const parent = parents[parents.length - 1]!
      if (typeof token === 'string' || token.kind === 'literal') {
        parent.appendChild(document.createTextNode(typeof token === 'string' ? token : token.text))
      } else if (token.kind === 'close') {
        parents.pop()
      } else {
        const node = token.node.cloneNode(token.kind === 'keep') as Element
        parent.appendChild(node)
        if (token.kind === 'open') parents.push(node)
      }
    }
    target.node.replaceChildren(translation, ...flags)
    showSource(target)
    target.applied = unit.text
    matched.set(target, true)
  }
  for (const [target, children] of originalChildren) {
    if (matched.get(target)) continue
    target.node.replaceChildren(...children)
    target.applied = undefined
    target.sourceCopy = undefined
    originalChildren.delete(target)
  }
  emit('matched', matched.size)
  refreshHighlights()
}
</script>

<style scoped>
.article-body .html-text :deep(.translation-source) {
  display: block;
  margin-block-end: 0.35em;
  line-height: inherit;
  overflow-wrap: anywhere;
}
.html-text :deep(.translation-mark[role='button']) {
  cursor: pointer;
  color: inherit;
  text-decoration: underline dashed;
  text-decoration-color: color-mix(in srgb, var(--slax-accent) 50%, transparent);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 6px;
}
.html-text :deep(.translation-mark.slax-mk-comment) {
  text-decoration-style: solid;
}
.html-text :deep(.translation-mark:is(:hover, .is-current)) {
  background: var(--slax-accent-bg);
}
.html-text :deep(.translation-mark:focus-visible) {
  outline: 2px solid var(--slax-accent);
  outline-offset: 2px;
}
</style>
