import { request } from '~/utils/request'

import { LineDecoder } from '@commons/frontend-utils/decoder'
import { RequestMethodType } from '@commons/frontend-utils/request'
import {
  type BookmarkTranslationEvent,
  type BookmarkTranslationInput,
  type BookmarkTranslationLanguage,
  type BookmarkTranslationRequest,
  type BookmarkTranslationSourceLanguage,
  type BookmarkTranslationSourceUnit,
  type BookmarkTranslationUnit,
  SNAPSHOT_TRANSLATION_MAX_CHARS,
  SNAPSHOT_TRANSLATION_MAX_UNITS} from '@slax-reader/contracts/bookmark-translation'
import { RESTMethodPath } from '@slax-reader/contracts/const'

export type BookmarkTranslationMode = 'original' | 'bilingual'
export type BookmarkTranslationTarget = { node: Element; unit: BookmarkTranslationSourceUnit; hints: string[] }
export type BookmarkTranslationParagraphStatus = 'loading' | 'offscreen' | 'failed'

type Detection = { skipped: string[]; sourceLanguages?: Partial<Record<string, BookmarkTranslationSourceLanguage>> }
type Done = Extract<BookmarkTranslationEvent, { type: 'done' }>
type Status = 'idle' | 'loading' | Done['status']
type PageTranslation = {
  units: Map<string, BookmarkTranslationUnit>
  skipped: Set<string>
  failed: Set<string>
  busy: Map<string, number>
  retryAt: number
  status: Status
  completion?: Done
  active?: { controller: AbortController; batch: BookmarkTranslationTarget[] }
}

const MAX_BUSY_RECHECKS = 2
const BUSY_RECHECK_DELAY_MS = 1500
const NO_ELIGIBLE_PARAGRAPHS: Done = { type: 'done', status: 'unavailable', reason: 'unsupported_prose' }
const SAME_LANGUAGE: Done = { type: 'done', status: 'complete', reason: 'same_language' }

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
  const completion = shallowRef<Done>()
  const units = shallowRef(new Map<string, BookmarkTranslationUnit>())
  const paragraphs = shallowRef(new Map<string, BookmarkTranslationParagraphStatus>())
  const language = ref<BookmarkTranslationLanguage | ''>('')
  const mode = ref<BookmarkTranslationMode>('original')
  const ready = ref(false)
  const visible = shallowRef<BookmarkTranslationTarget[]>([])
  const pages = new Map<BookmarkTranslationLanguage, PageTranslation>()
  let detector: Worker | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let detectionId = 0
  let pendingDetection: { request: number; resolve: (result: Detection) => void } | undefined

  function stopDetection() {
    detector?.terminate()
    detector = undefined
    pendingDetection?.resolve({ skipped: [] })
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
          pending.resolve(data)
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
    if (!detector || !ready.value) return Promise.resolve<Detection>({ skipped: [] })
    pendingDetection?.resolve({ skipped: [] })
    return new Promise<Detection>(resolve => {
      const request = ++detectionId
      pendingDetection = { request, resolve }
      detector!.postMessage({
        request, language: targetLanguage,
        targets: targets.map(({ unit, hints }) => ({ id: unit.id, source: unit.source, hints }))
      })
    })
  }

  function selectedPage() {
    return language.value ? pages.get(language.value) : undefined
  }

  function showViewport(page: PageTranslation) {
    const current = mode.value === 'bilingual' ? visible.value : []
    const visibleIds = new Set(current.map(({ unit }) => unit.id))
    const pending = new Map<string, BookmarkTranslationParagraphStatus>()
    if (mode.value === 'bilingual') {
      for (const id of page.busy.keys()) pending.set(id, visibleIds.has(id) ? 'loading' : 'offscreen')
      for (const { unit } of page.active?.batch ?? []) {
        if (!page.units.has(unit.id)) pending.set(unit.id, visibleIds.has(unit.id) ? 'loading' : 'offscreen')
      }
    }
    const sameLanguage = page.status !== 'stale' && page.status !== 'unavailable' &&
      current.length > 0 && current.every(({ unit }) => page.skipped.has(unit.id))
    completion.value = sameLanguage ? SAME_LANGUAGE : page.completion
    const loading = [...pending.values()].includes('loading')
    const viewportStatus = page.status === 'loading' && !loading ? 'idle' : page.status
    status.value = sameLanguage ? 'complete' : viewportStatus

    const next = new Map<string, BookmarkTranslationParagraphStatus>([
      ...Array.from(page.failed, id => [id, 'failed'] as const),
      ...pending
    ])
    if (next.size !== paragraphs.value.size || [...next].some(([id, progress]) => paragraphs.value.get(id) !== progress)) {
      paragraphs.value = next
    }
  }

  function show(page: PageTranslation) {
    if (page !== selectedPage()) return
    units.value = new Map(page.units)
    showViewport(page)
  }

  function cancel() {
    clearTimeout(timer)
    for (const page of pages.values()) {
      page.active?.controller.abort()
      page.active = undefined
      if (page.status === 'loading') page.status = 'idle'
    }
  }

  function schedule() {
    clearTimeout(timer)
    const page = selectedPage()
    if (page && !page.active && mode.value === 'bilingual' && visible.value.length && page.status !== 'stale' && page.status !== 'unavailable') {
      timer = setTimeout(pump, Math.max(60, page.retryAt - Date.now()))
    }
  }

  function setVisible(targets: BookmarkTranslationTarget[], hasEligible = true) {
    visible.value = targets
    if (!hasEligible) {
      mode.value = 'original'
      status.value = NO_ELIGIBLE_PARAGRAPHS.status
      completion.value = NO_ELIGIBLE_PARAGRAPHS
      return
    }
    const page = selectedPage()
    if (page) showViewport(page)
    schedule()
  }

  function selectLanguage(next: BookmarkTranslationLanguage) {
    let page = pages.get(next)
    if (!page) {
      page = { units: new Map(), skipped: new Set(), failed: new Set(), busy: new Map(), retryAt: 0, status: 'idle' }
      pages.set(next, page)
    }
    language.value = next
    show(page)
    schedule()
  }

  function retry(id?: string) {
    const page = selectedPage()
    if (!page) return
    page.status = 'idle'
    page.completion = undefined
    page.retryAt = 0
    if (id) {
      page.failed.delete(id)
      page.busy.delete(id)
    } else {
      page.failed.clear()
      page.busy.clear()
    }
    show(page)
    schedule()
  }

  async function pump() {
    const targetLanguage = language.value
    const snapshot = input.value
    const page = selectedPage()
    if (!snapshot || !targetLanguage || !page || page.active || mode.value !== 'bilingual') return
    const current = visible.value.filter(({ node }) => isVisibleTranslationTarget(node))
    const candidates = current.filter(({ unit }) => !page.units.has(unit.id) && !page.skipped.has(unit.id) && !page.failed.has(unit.id))
    if (!candidates.length) return

    const controller = new AbortController()
    const batch: BookmarkTranslationTarget[] = []
    const active = { controller, batch }
    page.active = active
    try {
      const options = candidates.slice(0, SNAPSHOT_TRANSLATION_MAX_UNITS)
      const { skipped, sourceLanguages } = await detect(options, targetLanguage)
      if (page.active !== active || page !== selectedPage()) return
      for (const id of skipped) {
        page.skipped.add(id)
        page.busy.delete(id)
      }
      let length = 0
      let sourceLanguage: BookmarkTranslationSourceLanguage | undefined
      for (const target of options) {
        if (page.skipped.has(target.unit.id) || !isVisibleTranslationTarget(target.node)) continue
        const detected = sourceLanguages?.[target.unit.id]
        if (batch.length && detected !== sourceLanguage) continue
        if (length + target.unit.source.length > SNAPSHOT_TRANSLATION_MAX_CHARS) break
        sourceLanguage = detected
        batch.push(target)
        length += target.unit.source.length
      }
      if (!batch.length) return
      page.status = 'loading'
      page.completion = undefined
      show(page)
      const body: BookmarkTranslationRequest = {
        ...snapshot,
        target_language: targetLanguage,
        ...(sourceLanguage && { source_language: sourceLanguage }),
        units: batch.map(target => target.unit)
      }
      const decoder = new LineDecoder()
      const receive = await request().stream({
        url: RESTMethodPath.BOOKMARK_TRANSLATION, method: RequestMethodType.post,
        headers: { 'Content-Type': 'application/json' }, body, signal: controller.signal
      })
      if (receive) await receive((chunk, done) => {
        if (page.active !== active) return
        const lines = decoder.decode(chunk)
        if (done) lines.push(...decoder.flush())
        for (const line of lines) {
          if (!line.trim()) continue
          const event = JSON.parse(line) as BookmarkTranslationEvent
          if (event.type === 'batch' && event.language === targetLanguage) {
            for (const unit of event.units) {
              const source = batch.find(target => target.unit.id === unit.id)?.unit
              if (!source || source.source !== unit.source || source.occurrence !== unit.occurrence) continue
              page.units.set(unit.id, unit)
              page.busy.delete(unit.id)
            }
            show(page)
          } else if (event.type === 'done') {
            page.completion = event
            page.status = event.status
          }
        }
      })
    } catch {
      if (page.active === active) page.status = 'failed'
    } finally {
      if (page.active === active) {
        page.active = undefined
        if (batch.length) {
          if (page.status === 'loading') page.status = 'failed'
          if (page.status !== 'stale' && page.status !== 'unavailable') {
            let recheck = false
            for (const { unit: { id } } of batch) {
              if (page.units.has(id)) continue
              const retries = page.busy.get(id) ?? 0
              if (page.status === 'busy' && retries < MAX_BUSY_RECHECKS) {
                page.busy.set(id, retries + 1)
                recheck = true
              } else {
                page.busy.delete(id)
                page.failed.add(id)
              }
            }
            if (recheck) {
              page.retryAt = Date.now() + BUSY_RECHECK_DELAY_MS
              page.status = 'loading'
            }
          }
        }
        show(page)
        if (page === selectedPage()) schedule()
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
      const page = selectedPage()
      if (page) show(page)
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
