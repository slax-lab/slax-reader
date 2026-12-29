<template>
  <div ref="body" class="html-text bookmark-translation-body" @click.capture="onMarkClick" @keydown="onMarkKey" />
</template>

<script setup lang="ts">
import { httpOriginalUrl, isNewsletterBookmarkTarget } from '~/utils/bookmarkSource'

import { BLANK_FLAG_CLASS, BlankMarkProcessor } from './processors/blank-mark.processor'
import { ClassIsolationProcessor } from './processors/class-isolation.processor'
import { DetailsProcessor } from './processors/details.processor'
import { IFrameProcessor } from './processors/iframe.processor'
import { ImageProcessor } from './processors/image.processor'
import { PhotoSwipeProcessor } from './processors/photo-swipe.processor'
import { SocialPostProcessor } from './processors/social-post.processor'
import { SpanProcessor } from './processors/span.processor'
import { SvgProcessor } from './processors/svg.processor'
import { observeTableLayout } from './processors/table-layout.processor'
import { TweetProcessor } from './processors/tweet.processor'
import { ArticleStyle, type WebProcessorContext } from './processors/types'
import { WechatHeaderProcessor } from './processors/wechat-header.processor'
import { WechatVideoProcessor } from './processors/wechat-video.processor'
import { projectTranslationHighlights, sourceAnnotationBlocks, translationAnnotationBlocks, translationHighlightNodes } from './Selection/translationHighlights'
import { fitsSnapshotTranslationUnit, snapshotTranslationBlankLineRanges, snapshotTranslationInlineRanges, snapshotTranslationLeafBlocks, snapshotTranslationRunOffsets, snapshotTranslationSourceText, snapshotTranslationTextWalker } from './snapshotTranslationBlocks'
import {
  type BookmarkTranslationUnit,
  parseSnapshotTranslation,
  SNAPSHOT_TRANSLATION_MAX_CONTEXT,
  snapshotTranslationMarkers,
  type SnapshotTranslationSource,
  snapshotTranslationSource} from '@slax-reader/contracts/bookmark-translation'
import Preview from '~/components/ImagePreview'
import { type BookmarkTranslationParagraphStatus, type BookmarkTranslationTarget,isVisibleTranslationTarget } from '~/composables/bookmark/useBookmarkTranslation'

const props = defineProps<{
  html: string
  language: string
  units: ReadonlyMap<string, BookmarkTranslationUnit>
  targetUrl: string
  articleStyle?: ArticleStyle
  visible: boolean
  paragraphs?: ReadonlyMap<string, BookmarkTranslationParagraphStatus>
  originalProse?: HTMLElement
  highlightLabel?: string
  loadingLabel?: string
  retryLabel?: string
}>()
const emit = defineEmits<{
  visibleTargets: [targets: BookmarkTranslationTarget[], hasEligible: boolean]
  retry: [id: string]
  openMark: [id: string]
  screenLockUpdate: [locked: boolean]
}>()
const body = ref<HTMLElement>()
const idPrefix = `translation-${useId()}-`
const blankFlag = `template.${BLANK_FLAG_CLASS}`
type Target = BookmarkTranslationTarget & { source: SnapshotTranslationSource<Element>; sourceCopy: HTMLElement; output: HTMLElement; applied?: string }
const targets: Target[] = []
const inlineBlocks: HTMLElement[] = []
const sourceText = new WeakMap<Element, string>()
type ParagraphRun = { start: number; end: number; node: HTMLElement; source: HTMLElement }
const paragraphRuns = new WeakMap<Element, ParagraphRun[]>()
const highlightProjection = { rows: new WeakMap<Element, string>(), marks: new WeakMap<Element, string>() }
let held: DocumentFragment | undefined
const layoutCleanups: (() => void)[] = []
let highlightTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(clearLayout)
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
  targets.length = 0
  inlineBlocks.length = 0
  prose.querySelectorAll(`script, ${blankFlag}`).forEach(node => node.remove())
  new ClassIsolationProcessor().process({ container })
  const context = presentationContext(prose)
  // Identify authored metadata and empty spans before rewriting IDs or adding translation wrappers.
  for (const processor of [
    new WechatHeaderProcessor(),
    new SvgProcessor(),
    new IFrameProcessor(),
    new WechatVideoProcessor(),
    new DetailsProcessor(),
    new SpanProcessor(),
    new TweetProcessor(),
    new SocialPostProcessor()
  ]) {
    if (processor.match(context)) processor.process(context)
  }
  const fragmentIds = new Map<string, string>()
  const idOwners = new WeakSet<Element>()
  const registerFragment = (value: string) => {
    const existing = fragmentIds.get(value)
    if (existing) return existing
    const prefixed = idPrefix + value
    // Nuxt uses the decoded hash as a selector when reading the target's scroll margin.
    const id = CSS.escape(prefixed) === prefixed ? prefixed : `fragment-${idPrefix}${fragmentIds.size}`
    fragmentIds.set(value, id)
    return id
  }
  for (const node of prose.querySelectorAll('[id]')) {
    idOwners.add(node)
    node.id = registerFragment(node.id)
  }
  for (const anchor of prose.querySelectorAll<HTMLAnchorElement>('a[name]')) {
    const name = anchor.getAttribute('name')!
    if (name && !fragmentIds.has(name)) {
      if (anchor.id) fragmentIds.set(name, anchor.id)
      else {
        anchor.id = registerFragment(name)
        idOwners.add(anchor)
      }
    }
    anchor.removeAttribute('name')
  }
  for (const anchor of prose.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = anchor.getAttribute('href')!
    if (href.startsWith('#')) {
      anchor.target = ''
      const fragment = href.slice(1)
      let key = fragment
      if (!fragmentIds.has(key)) {
        try {
          key = decodeURIComponent(fragment.replace(/%(?![\da-f]{2})/gi, '%25'))
        } catch {
          continue
        }
      }
      const target = fragmentIds.get(key)
      if (target) anchor.setAttribute('href', `#${target === idPrefix + key ? idPrefix + fragment : target}`)
      continue
    }
    let url: URL
    try {
      url = new URL(href, props.targetUrl)
    } catch {
      anchor.removeAttribute('href')
      continue
    }
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) {
      anchor.removeAttribute('href')
      continue
    }
    anchor.href = url.href
    anchor.target = '_blank'
    anchor.rel = 'noopener noreferrer'
  }
  const occurrences = new Map<string, number>()
  const leafBlocks = snapshotTranslationLeafBlocks(prose)
  const splitIds = new Set<string>()
  const imageParents = new Set<Element>()
  const imageRuns: HTMLElement[] = []
  const imageSourceBreaks = new Map<Element, Set<Element>>()
  const wrapRange = (range: Range) => {
    const block = inertDocument.createElement('span')
    block.appendChild(range.extractContents())
    for (const node of block.querySelectorAll('[id]')) {
      if (!idOwners.has(node)) splitIds.add(node.id)
    }
    range.insertNode(block)
    return block
  }
  // A range can cross formatting ancestors. Wrap the later ranges first.
  for (const { range, imageParent, sourceBreaks } of snapshotTranslationInlineRanges(prose, leafBlocks, { splitImages: true }).reverse()) {
    const block = wrapRange(range)
    if (imageParent) {
      imageParents.add(imageParent)
      imageRuns.push(block)
      if (sourceBreaks.length) imageSourceBreaks.set(block, new Set(sourceBreaks))
    } else {
      inlineBlocks.push(block)
    }
  }
  inlineBlocks.reverse()
  imageRuns.reverse()
  const wholeBlocks = leafBlocks.filter(block => !imageParents.has(block))
  const nodes = [...wholeBlocks, ...inlineBlocks, ...imageRuns]
  for (const block of translationAnnotationBlocks(prose, inlineBlocks)) sourceText.set(block, snapshotTranslationSourceText(block))
  const encode = (node: Element, breaks?: Set<Element>) => {
    const source = snapshotTranslationSource(node)
    if (!source || !breaks) return source
    // The breaks belong to the visible source line even when its translation has no break.
    for (const [id, marker] of source.markers) {
      if (marker.kind === 'keep' && breaks.has(marker.node)) {
        source.source = source.source.replace(`⟦${id}⟧`, '')
        source.markers.delete(id)
      }
    }
    source.source = source.source.trimEnd()
    return source
  }
  const extracted = nodes.map(node => encode(node, imageSourceBreaks.get(node)))
  const pieces = new Map<HTMLElement, { paragraph: Element; start: number; end: number }>()
  const split = new Set<Element>()
  const splitParagraphs = new Set<Element>()
  for (const [index, node] of [...nodes].entries()) {
    const source = extracted[index]
    if (!source || fitsSnapshotTranslationUnit(source.source, source.markers.size)) continue
    const paragraph = node.matches('p') ? node : imageRuns.some(run => run === node) ? node.closest('p') : null
    if (!paragraph) continue
    const ranges = snapshotTranslationBlankLineRanges(node)
    // Keep the parent annotation and its text offsets. The wrappers are only translation targets.
    const candidateRuns = snapshotTranslationRunOffsets(paragraph, ranges)
    if (!candidateRuns.some(({ range }) => {
      const block = inertDocument.createElement('span')
      block.appendChild(range.cloneContents())
      const unit = snapshotTranslationSource(block)
      return unit && fitsSnapshotTranslationUnit(unit.source, unit.markers.size)
    })) continue
    split.add(node)
    splitParagraphs.add(paragraph)
    const added = candidateRuns.reverse().map(({ range, start, end }) => {
      const piece = wrapRange(range)
      pieces.set(piece, { paragraph, start, end })
      return piece
    }).reverse()
    nodes.push(...added)
    extracted.push(...added.map(piece => encode(piece, imageSourceBreaks.get(node))))
  }
  // Rows around the same image can compete for the reading anchor even when only one needed splitting.
  for (const paragraph of splitParagraphs) {
    const intactRuns = imageRuns.filter(run => !split.has(run) && paragraph.contains(run))
    const ranges = intactRuns.map(node => {
      const range = inertDocument.createRange()
      range.selectNodeContents(node)
      return range
    })
    for (const [index, { start, end }] of snapshotTranslationRunOffsets(paragraph, ranges).entries()) {
      pieces.set(intactRuns[index]!, { paragraph, start, end })
    }
  }
  // Keep the first fragment of a split wrapper and place all destinations below the reader toolbar.
  const firstIds = new Set<string>()
  for (const node of prose.querySelectorAll('[id]')) {
    if (splitIds.has(node.id) && firstIds.has(node.id)) {
      node.removeAttribute('id')
      continue
    }
    if (splitIds.has(node.id)) firstIds.add(node.id)
    node.classList.add('translation-fragment-anchor')
  }
  new BlankMarkProcessor().process({ container })
  for (const [index, node] of nodes.entries()) {
    const source = extracted[index]
    if (!source || split.has(node)) continue
    const occurrence = occurrences.get(source.source) ?? 0
    occurrences.set(source.source, occurrence + 1)
    const sourceCopy = document.createElement('span')
    sourceCopy.className = 'translation-source'
    const output = document.createElement('span')
    output.className = 'translation-output'
    const hints = [node.closest('[lang]')?.getAttribute('lang') ?? '']
    for (const marker of source.markers.values()) {
      if (marker.kind === 'open') hints.push(marker.node.getAttribute('lang') ?? '')
      // Keep protected nodes separate from the source DOM where annotations are drawn.
      if (marker.kind === 'keep') marker.node = marker.node.cloneNode(true) as Element
    }
    for (const child of Array.from(node.childNodes)) {
      if (!(child instanceof Element && child.matches(blankFlag))) sourceCopy.appendChild(child)
    }
    node.appendChild(sourceCopy)
    node.appendChild(output)
    targets.push({
      node, source, sourceCopy, output, hints,
      unit: {
        id: `p${index + 1}`, source: source.source, occurrence, markers: snapshotTranslationMarkers(source),
        // Keep the cache context of existing leaf paragraphs when adding source runs.
        before: index < wholeBlocks.length ? extracted[index - 1]?.source.slice(-SNAPSHOT_TRANSLATION_MAX_CONTEXT) : undefined,
        after: index + 1 < wholeBlocks.length ? extracted[index + 1]?.source.slice(0, SNAPSHOT_TRANSLATION_MAX_CONTEXT) : undefined
      }
    })
  }
  // Keep a reading anchor even when a visible source run cannot be translated.
  for (const [node, { paragraph, start, end }] of pieces) {
    const source = node.querySelector<HTMLElement>(':scope > .translation-source') ?? node
    const run = { start, end, node, source }
    const runs = paragraphRuns.get(paragraph)
    if (runs) runs.push(run)
    else paragraphRuns.set(paragraph, [run])
  }
  for (const paragraph of splitParagraphs) {
    paragraphRuns.get(paragraph)?.sort((first, second) => first.start - second.start)
  }
  if (inlineBlocks.length || imageRuns.length || pieces.size) {
    targets.sort((first, second) => {
      const position = first.node.compareDocumentPosition(second.node)
      if (!position) return 0
      return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    })
  }
  for (const child of Array.from(prose.childNodes)) held.appendChild(child)
  apply()
  display()
  observeTargets()
}, { flush: 'post' })

watch([() => props.units, () => props.paragraphs, () => props.language], apply, { flush: 'post' })
watch(() => props.visible, () => { display(); observeTargets() }, { flush: 'post' })
watch([() => props.originalProse, () => props.visible], ([original, active], _, onCleanup) => {
  if (!original || !active) return
  const observer = new MutationObserver(refreshHighlights)
  observer.observe(original, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-uuid', 'class'] })
  onCleanup(() => observer.disconnect())
  refreshHighlights()
}, { flush: 'post', immediate: true })

let viewportObserver: IntersectionObserver | undefined

function observeTargets() {
  viewportObserver?.disconnect()
  if (!props.visible) return
  const eligible = targets.filter(({ unit }) =>
    fitsSnapshotTranslationUnit(unit.source, unit.markers.length)
  )
  if (!eligible.length) {
    emit('visibleTargets', [], false)
    return
  }
  if (typeof IntersectionObserver === 'undefined') return
  const boundary = Math.max(0, Math.round(document.querySelector('.snapshot-topbar')?.getBoundingClientRect().bottom ?? 0))
  const notify = () => emit('visibleTargets', eligible.filter(target => isVisibleTranslationTarget(target.sourceCopy)).map(target => ({ ...target, node: target.sourceCopy })), true)
  viewportObserver = new IntersectionObserver(notify, { rootMargin: `-${boundary}px 0px 0px`, threshold: [0, 0.05] })
  for (const target of eligible) viewportObserver.observe(target.sourceCopy)
  notify()
}

onScopeDispose(() => viewportObserver?.disconnect())

function refreshHighlights() {
  if (!body.value || !props.originalProse || !props.visible || !props.highlightLabel) return
  projectTranslationHighlights(props.originalProse, body.value, inlineBlocks, sourceText, highlightProjection, props.highlightLabel)
}

function clickedMarkId(event: Event) {
  const target = event.target
  if (!(target instanceof Element)) return
  const mark = target.closest('[data-translation-mark]')
  if (mark) return highlightProjection.marks.get(mark)
}

function onMarkClick(event: MouseEvent) {
  const id = clickedMarkId(event)
  if (!id) return
  event.preventDefault()
  if (event.target instanceof HTMLImageElement) event.stopPropagation()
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
  if (!props.visible || !body.value) return false
  const marks = translationHighlightNodes(body.value, id, highlightProjection.marks)
  if (!marks.length) return false
  clearTimeout(highlightTimer)
  for (const mark of flashed) mark.classList.remove('is-current', 'hl-flash')
  flashed = marks
  marks[0]!.scrollIntoView({ behavior: 'instant', block: 'center' })
  for (const mark of marks) mark.classList.add(mark.localName === 'slax-mark' ? 'hl-flash' : 'is-current')
  highlightTimer = setTimeout(() => {
    for (const mark of marks) mark.classList.remove('is-current', 'hl-flash')
    flashed = []
  }, 1600)
  return true
}

function resolveSourceRange(range: Range) {
  const original = props.originalProse
  if (!original || !body.value) return
  const blocks = translationAnnotationBlocks(body.value, inlineBlocks)
  const block = blocks.find(node => node.contains(range.commonAncestorContainer))
  if (!block) return
  const row = block.querySelector(':scope > .translation-source') ?? block
  if (!row.contains(range.commonAncestorContainer)) return
  // An image-split source paragraph can contain several independent translation outputs.
  for (const output of row.querySelectorAll('.translation-output:not(:empty)')) {
    if (range.intersectsNode(output)) return
  }
  const text = sourceText.get(block)
  if (snapshotTranslationSourceText(row, true) !== text) return
  const sameText = (node: Element, value: string | null | undefined) => node.localName === block.localName && value === text
  const sourceMatches = sourceAnnotationBlocks(original).filter(({ tag, range }) => tag === block.localName && snapshotTranslationSourceText(range) === text)
  const targetMatches = blocks.filter(node => sameText(node, sourceText.get(node)))
  const source = sourceMatches[targetMatches.indexOf(block)]
  if (!source || sourceMatches.length !== targetMatches.length) return

  const prefix = document.createRange()
  prefix.selectNodeContents(row)
  prefix.setEnd(range.startContainer, range.startOffset)
  const selectedText = snapshotTranslationSourceText(range)
  if (!selectedText) return
  const start = snapshotTranslationSourceText(prefix, true).length
  const end = start + selectedText.length
  const walker = snapshotTranslationTextWalker(source.range.commonAncestorContainer)
  const mapped = document.createRange()
  let consumed = 0
  let began = false
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!source.range.intersectsNode(node)) continue
    const next = consumed + (node as Text).length
    if (!began && start < next) {
      mapped.setStart(node, start - consumed)
      began = true
    }
    if (began && end <= next) {
      mapped.setEnd(node, end - consumed)
      return mapped.toString() === selectedText ? mapped : undefined
    }
    consumed = next
  }
}

defineExpose({
  readingRoot: () => props.visible ? body.value : held,
  sourceText: (node: Element) => sourceText.get(node),
  paragraphRuns: (node: Element) => paragraphRuns.get(node),
  revealMark,
  resolveSourceRange
})

function clearLayout() {
  for (const cleanup of layoutCleanups.splice(0)) cleanup()
}

function presentationContext(container: HTMLElement): WebProcessorContext {
  return {
    container,
    url: new URL(props.targetUrl),
    articleStyle: props.articleStyle ?? ArticleStyle.Default,
    callbacks: {
      screenLockUpdate: locked => emit('screenLockUpdate', locked),
      showImagePreview: Preview.showImagePreview,
      websiteClick: () => {
        const href = httpOriginalUrl(props.targetUrl)
        if (href) window.open(href)
      }
    },
    cleanups: layoutCleanups
  }
}

function display() {
  const root = body.value
  if (!root || !held) return
  clearLayout()
  if (props.visible) {
    root.appendChild(held)
    const context = presentationContext(root)
    new ImageProcessor().process(context)
    const gallery = new PhotoSwipeProcessor()
    if (gallery.match(context)) gallery.process(context)
    const stopTableLayout = observeTableLayout(root, isNewsletterBookmarkTarget(props.targetUrl))
    if (stopTableLayout) layoutCleanups.push(stopTableLayout)
    refreshHighlights()
  } else {
    for (const child of Array.from(root.childNodes)) held.appendChild(child)
  }
}

function apply() {
  const boundary = document.querySelector('.snapshot-topbar')?.getBoundingClientRect().bottom ?? 0
  const anchor = props.visible ? targets.find(({ sourceCopy }) => isVisibleTranslationTarget(sourceCopy))?.sourceCopy : undefined
  const anchorTop = anchor?.getBoundingClientRect().top
  const bySource = new Map(Array.from(props.units.values(), unit => [JSON.stringify([unit.source, unit.occurrence]), unit]))
  for (const target of targets) {
    const unit = bySource.get(JSON.stringify([target.unit.source, target.unit.occurrence]))
    const text = unit && unit.text !== target.source.source ? unit.text : undefined
    const progress = props.paragraphs?.get(target.unit.id)
    const signature = JSON.stringify([props.language, text, progress])
    if (target.applied === signature) continue
    target.applied = signature
    target.output.replaceChildren()
    if (text) {
      const tokens = parseSnapshotTranslation(target.source, text)
      if (!tokens) continue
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
          node.removeAttribute('id')
          if (token.kind === 'keep') node.querySelectorAll('[id]').forEach(child => child.removeAttribute('id'))
          parent.appendChild(node)
          if (token.kind === 'open') parents.push(node)
        }
      }
      target.output.appendChild(translation)
    } else if (progress === 'loading' || progress === 'offscreen') {
      const indicator = document.createElement('span')
      indicator.className = 'translation-pending'
      if (progress === 'loading') indicator.setAttribute('role', 'status')
      else indicator.classList.add('is-offscreen')
      const spinner = document.createElement('span')
      spinner.className = 'i-svg-spinners:90-ring'
      spinner.setAttribute('aria-hidden', 'true')
      indicator.appendChild(spinner)
      indicator.appendChild(document.createTextNode(props.loadingLabel ?? ''))
      target.output.appendChild(indicator)
    } else if (progress === 'failed') {
      const button = document.createElement('button')
      button.className = 'translation-retry'
      button.type = 'button'
      button.textContent = props.retryLabel ?? ''
      button.addEventListener('click', () => emit('retry', target.unit.id))
      target.output.appendChild(button)
    }
  }
  if (anchor && anchorTop !== undefined && anchor.getBoundingClientRect().bottom > boundary) {
    const delta = anchor.getBoundingClientRect().top - anchorTop
    if (delta) window.scrollBy({ top: delta, behavior: 'instant' })
  }
  refreshHighlights()
}
</script>

<style scoped>
.html-text :deep(.translation-source) {
  display: block;
  line-height: inherit;
  overflow-wrap: anywhere;
}
.html-text :deep(.translation-fragment-anchor) {
  scroll-margin-block-start: var(--slax-header-h-snapshot);
}
@media (max-width: 768px) {
  .html-text :deep(.translation-fragment-anchor) {
    scroll-margin-block-start: var(--slax-header-h-mobile);
  }
}
@media (prefers-reduced-motion: reduce) {
  .html-text :deep(.translation-pending > span) { animation: none; }
}
.html-text :deep(.translation-output:not(:empty)) {
  display: block;
  margin-block-start: 0.35em;
  overflow-anchor: none;
}
.html-text :deep(.translation-pending),
.html-text :deep(.translation-retry) {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  font: var(--slax-font-size-sm, 13px)/1.5 var(--slax-font-sans);
  color: var(--slax-accent);
}
.html-text :deep(.translation-pending.is-offscreen) { visibility: hidden; }
.html-text :deep(.translation-retry) {
  background: transparent;
  border: 0;
  cursor: pointer;
  padding: 0;
}
:global([data-slax-theme='eink'] .translation-pending .i-svg-spinners\:90-ring) {
  animation: none;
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
