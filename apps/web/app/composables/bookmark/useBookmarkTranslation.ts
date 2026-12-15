import { request } from '~/utils/request'

import { LineDecoder } from '@commons/frontend-utils/decoder'
import { RequestMethodType } from '@commons/frontend-utils/request'
import { BOOKMARK_TRANSLATION_PATH, type BookmarkTranslationEvent, type BookmarkTranslationRequest, type BookmarkTranslationUnit } from '@slax-reader/contracts/bookmark-translation'

export type BookmarkTranslationMode = 'original' | 'translation' | 'bilingual'

type Status = 'idle' | 'loading' | Extract<BookmarkTranslationEvent, { type: 'done' }>['status']

export function useBookmarkTranslation(input: ComputedRef<BookmarkTranslationRequest | null>) {
  const status = ref<Status>('idle')
  const units = shallowRef(new Map<string, BookmarkTranslationUnit>())
  const language = ref('')
  const mode = ref<BookmarkTranslationMode>('original')
  let active: AbortController | undefined

  const reset = () => {
    active?.abort()
    active = undefined
    status.value = 'idle'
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
    const decoder = new LineDecoder()
    try {
      const receive = await request().stream({
        url: BOOKMARK_TRANSLATION_PATH,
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
          if (event.type === 'batch') {
            language.value = event.language
            const next = new Map(units.value)
            for (const unit of event.units) next.set(unit.id, unit)
            units.value = next
          } else if (event.type === 'done') {
            status.value = event.status
            if (event.status === 'stale' || event.status === 'unavailable') {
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
      }
    }
  }

  return { status, units, language, mode, start }
}
