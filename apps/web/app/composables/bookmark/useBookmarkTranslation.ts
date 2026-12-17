import { request } from '~/utils/request'

import { LineDecoder } from '@commons/frontend-utils/decoder'
import { RequestMethodType } from '@commons/frontend-utils/request'
import type { BookmarkTranslationEvent, BookmarkTranslationRequest, BookmarkTranslationUnit } from '@slax-reader/contracts/bookmark-translation'
import { RESTMethodPath } from '@slax-reader/contracts/const'

export type BookmarkTranslationMode = 'original' | 'translation' | 'bilingual'

type Completion = Extract<BookmarkTranslationEvent, { type: 'done' }>
type Status = 'idle' | 'loading' | Completion['status']

export function useBookmarkTranslation(input: ComputedRef<BookmarkTranslationRequest | null>) {
  const status = ref<Status>('idle')
  const completion = shallowRef<Completion>()
  const units = shallowRef(new Map<string, BookmarkTranslationUnit>())
  const language = ref('')
  const mode = ref<BookmarkTranslationMode>('original')
  let active: AbortController | undefined

  const reset = () => {
    active?.abort()
    active = undefined
    status.value = 'idle'
    completion.value = undefined
    mode.value = 'original'
    units.value = new Map()
    language.value = ''
  }

  watch([() => input.value?.bookmark_uid, () => input.value?.body_version], reset, { flush: 'sync' })
  onScopeDispose(reset)

  const start = async () => {
    if (!input.value || status.value === 'loading') return
    const controller = new AbortController()
    active = controller
    status.value = 'loading'
    completion.value = undefined
    const decoder = new LineDecoder()
    let receivedUnits = new Map<string, BookmarkTranslationUnit>()
    try {
      const receive = await request().stream({
        url: RESTMethodPath.BOOKMARK_TRANSLATION,
        method: RequestMethodType.post,
        headers: { 'Content-Type': 'application/json' },
        body: input.value,
        signal: controller.signal
      })
      if (!receive) return
      await receive((chunk, done) => {
        if (controller !== active) return
        const lines = decoder.decode(chunk)
        if (done) lines.push(...decoder.flush())
        for (const line of lines) {
          if (!line.trim()) continue
          const event = JSON.parse(line) as BookmarkTranslationEvent
          if (event.type !== 'done' && event.language !== language.value) {
            if (language.value && units.value.size) units.value = new Map()
            receivedUnits = new Map()
            language.value = event.language
          }
          if (event.type === 'batch') {
            const next = new Map(receivedUnits)
            for (const unit of event.units) next.set(unit.id, unit)
            receivedUnits = next
            units.value = next
          } else if (event.type === 'done') {
            completion.value = event
            status.value = event.status
            if (event.status === 'stale' || event.status === 'unavailable' || event.reason === 'same_language') {
              mode.value = 'original'
              units.value = new Map()
            }
          }
        }
      })
    } catch {
      if (controller === active && status.value === 'loading') status.value = units.value.size ? 'partial' : 'failed'
    } finally {
      if (controller === active) {
        active = undefined
        if (status.value === 'loading') status.value = units.value.size ? 'partial' : 'failed'
        if (!units.value.size) mode.value = 'original'
      }
    }
  }

  return { status, completion, units, language, mode, start }
}
