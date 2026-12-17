import { request } from '~/utils/request'

import { LineDecoder } from '@commons/frontend-utils/decoder'
import { RequestMethodType } from '@commons/frontend-utils/request'
import {
  type BookmarkTranslationEvent,
  type BookmarkTranslationInput,
  type BookmarkTranslationLanguage,
  type BookmarkTranslationRequest,
  type BookmarkTranslationSourceUnit,
  type BookmarkTranslationUnit,
  SNAPSHOT_TRANSLATION_MAX_CHARS,
  SNAPSHOT_TRANSLATION_MAX_UNITS} from '@slax-reader/contracts/bookmark-translation'
import { RESTMethodPath } from '@slax-reader/contracts/const'

export type BookmarkTranslationMode = 'original' | 'bilingual'
export type BookmarkTranslationTarget = { node: Element; unit: BookmarkTranslationSourceUnit; hints: string[] }
export type BookmarkTranslationParagraphStatus = 'loading' | 'failed'

type Status = 'idle' | 'loading' | Extract<BookmarkTranslationEvent, { type: 'done' }>['status']
type PageTranslation = { units: Map<string, BookmarkTranslationUnit>; skipped: Set<string>; failed: Set<string> }

export function isVisibleTranslationTarget(node: Element) {
  if (!node.isConnected) return false
  const rect = node.getBoundingClientRect()
  const boundary = document.querySelector('.snapshot-topbar')?.getBoundingClientRect().bottom ?? 0
  const viewport = window.visualViewport
  const top = Math.max(boundary, viewport?.offsetTop ?? 0)
  const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight)
  return rect.width > 0 && rect.height > 0 && rect.bottom > top && rect.top < bottom
}

export function useBookmarkTranslation(input: ComputedRef<BookmarkTranslationInput | null>) {
  const status = ref<Status>('idle')
  const completion = shallowRef<Extract<BookmarkTranslationEvent, { type: 'done' }>>()
  const units = shallowRef(new Map<string, BookmarkTranslationUnit>())
  const paragraphs = shallowRef(new Map<string, BookmarkTranslationParagraphStatus>())
  const language = ref<BookmarkTranslationLanguage | ''>('')
  const mode = ref<BookmarkTranslationMode>('original')
  const ready = ref(false)
  const visible = shallowRef<BookmarkTranslationTarget[]>([])
  const pages = new Map<BookmarkTranslationLanguage, PageTranslation>()
  let detector: Worker | undefined
  let active: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let detectionId = 0
  let pendingDetection: { request: number; resolve: (skipped: string[]) => void } | undefined

  function stopDetection() {
    detector?.terminate()
    detector = undefined
    pendingDetection?.resolve([])
    pendingDetection = undefined
  }

  function prepare() {
    if (ready.value || detector) return
    try {
      detector = new Worker(new URL('../../utils/snapshotTranslationLanguage.worker.ts', import.meta.url), { type: 'module' })
      detector.onmessage = ({ data }) => {
        if (data.ready) ready.value = true
        const pending = pendingDetection
        if (pending && pending.request === data.request) {
          pending.resolve(data.skipped)
          pendingDetection = undefined
        }
      }
      detector.onerror = () => {
        stopDetection()
        ready.value = true
      }
    } catch {
      ready.value = true
    }
  }

  function detect(targets: BookmarkTranslationTarget[], targetLanguage: BookmarkTranslationLanguage) {
    if (!detector || !ready.value) return Promise.resolve<string[]>([])
    pendingDetection?.resolve([])
    return new Promise<string[]>(resolve => {
      const request = ++detectionId
      pendingDetection = { request, resolve }
      detector!.postMessage({
        request, language: targetLanguage,
        targets: targets.map(({ unit, hints }) => ({ id: unit.id, source: unit.source, hints }))
      })
    })
  }

  function show(page: PageTranslation, loading: readonly BookmarkTranslationTarget[] = []) {
    units.value = new Map(page.units)
    paragraphs.value = new Map([
      ...Array.from(page.failed, id => [id, 'failed'] as const),
      ...loading.map(target => [target.unit.id, 'loading'] as const)
    ])
  }

  function cancel() {
    clearTimeout(timer)
    active?.abort()
    active = undefined
  }

  function schedule() {
    clearTimeout(timer)
    if (!active && mode.value === 'bilingual' && visible.value.length && status.value !== 'stale' && status.value !== 'unavailable') {
      timer = setTimeout(pump, 60)
    }
  }

  function setVisible(targets: BookmarkTranslationTarget[]) {
    visible.value = targets
    schedule()
  }

  function selectLanguage(next: BookmarkTranslationLanguage) {
    if (next !== language.value) {
      cancel()
      completion.value = undefined
      status.value = 'idle'
      language.value = next
    }
    let page = pages.get(next)
    if (!page) {
      page = { units: new Map(), skipped: new Set(), failed: new Set() }
      pages.set(next, page)
    }
    show(page)
    schedule()
  }

  function retry(id?: string) {
    if (!language.value) return
    const page = pages.get(language.value)
    if (!page) return
    status.value = 'idle'
    if (id) page.failed.delete(id)
    else page.failed.clear()
    show(page)
    schedule()
  }

  async function pump() {
    const targetLanguage = language.value
    const snapshot = input.value
    if (!snapshot || !targetLanguage || active || mode.value !== 'bilingual') return
    const page = pages.get(targetLanguage)!
    const candidates = visible.value.filter(({ node, unit }) =>
      isVisibleTranslationTarget(node) && !page.units.has(unit.id) && !page.skipped.has(unit.id) && !page.failed.has(unit.id)
    )
    if (!candidates.length) {
      const current = visible.value.filter(({ node }) => isVisibleTranslationTarget(node))
      if (current.length && current.every(({ unit }) => page.skipped.has(unit.id))) {
        completion.value = { type: 'done', status: 'complete', reason: 'same_language' }
        status.value = 'complete'
      }
      return
    }

    const controller = new AbortController()
    active = controller
    let batch: BookmarkTranslationTarget[] = []
    try {
      const options = candidates.slice(0, SNAPSHOT_TRANSLATION_MAX_UNITS)
      const skipped = await detect(options, targetLanguage)
      if (active !== controller) return
      for (const id of skipped) page.skipped.add(id)
      let length = 0
      for (const target of options) {
        if (page.skipped.has(target.unit.id) || !isVisibleTranslationTarget(target.node)) continue
        if (length + target.unit.source.length > SNAPSHOT_TRANSLATION_MAX_CHARS) break
        batch.push(target)
        length += target.unit.source.length
      }
      if (!batch.length) return
      status.value = 'loading'
      completion.value = undefined
      show(page, batch)
      const body: BookmarkTranslationRequest = { ...snapshot, target_language: targetLanguage, units: batch.map(target => target.unit) }
      const decoder = new LineDecoder()
      const receive = await request().stream({
        url: RESTMethodPath.BOOKMARK_TRANSLATION, method: RequestMethodType.post,
        headers: { 'Content-Type': 'application/json' }, body, signal: controller.signal
      })
      if (receive) await receive((chunk, done) => {
        if (active !== controller) return
        const lines = decoder.decode(chunk)
        if (done) lines.push(...decoder.flush())
        for (const line of lines) {
          if (!line.trim()) continue
          const event = JSON.parse(line) as BookmarkTranslationEvent
          if (event.type === 'batch' && event.language === targetLanguage) {
            for (const unit of event.units) {
              const source = batch.find(target => target.unit.id === unit.id)?.unit
              if (source?.source === unit.source && source.occurrence === unit.occurrence) page.units.set(unit.id, unit)
            }
            show(page, batch.filter(target => !page.units.has(target.unit.id)))
          } else if (event.type === 'done') {
            completion.value = event
            status.value = event.status
          }
        }
      })
    } catch {
      if (active === controller) status.value = 'failed'
    } finally {
      if (active === controller) {
        active = undefined
        if (batch.length) {
          if (status.value !== 'stale' && status.value !== 'unavailable') {
            for (const { unit } of batch) if (!page.units.has(unit.id)) page.failed.add(unit.id)
          }
          if (status.value === 'loading') status.value = 'failed'
          show(page)
        }
        if (status.value !== 'stale' && status.value !== 'unavailable') schedule()
      }
    }
  }

  watch([() => input.value?.bookmark_uid, () => input.value?.body_version], () => {
    cancel()
    visible.value = []
    pages.clear()
    units.value = new Map()
    paragraphs.value = new Map()
    status.value = 'idle'
    completion.value = undefined
    language.value = ''
    mode.value = 'original'
  }, { flush: 'sync' })
  watch(mode, next => {
    if (next === 'original') {
      cancel()
      if (language.value) show(pages.get(language.value)!)
    } else schedule()
  }, { flush: 'sync' })
  onMounted(() => watch(input, (value, _, onCleanup) => {
    if (!value) return
    const frame = requestAnimationFrame(prepare)
    onCleanup(() => cancelAnimationFrame(frame))
  }, { immediate: true, flush: 'post' }))
  onScopeDispose(() => { cancel(); stopDetection() })

  return { status, completion, units, paragraphs, language, mode, ready, selectLanguage, setVisible, retry }
}
