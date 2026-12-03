import { defaultReaderTypography, type ReaderTypography, resolveReaderTypography } from '~/utils/readerTypography'

import { saveOfflineReaderTypography } from '~/offline/public-reader'

const sizeKey = 'slax:reader-text-size'

export function hasReaderProse(detail?: { content?: string | null; pdf?: unknown; type?: unknown } | null) {
  const content = detail?.content?.trimStart()
  return Boolean(content && !detail?.pdf && detail?.type !== 'pdf' && !content.startsWith('<slax-photo-swipe-topic'))
}

export function readReaderAppearance(storage: Pick<Storage, 'getItem'>): ReaderTypography {
  return resolveReaderTypography(storage.getItem(sizeKey))
}

export function writeReaderAppearance(storage: Pick<Storage, 'setItem' | 'removeItem'>, appearance: ReaderTypography) {
  if (appearance.size === 'standard') storage.removeItem(sizeKey)
  else storage.setItem(sizeKey, appearance.size)
}

export function useReaderAppearance() {
  const appearance = shallowRef(defaultReaderTypography)
  onMounted(() => {
    try {
      appearance.value = readReaderAppearance(window.localStorage)
    } catch {
      // Storage may be unavailable in private browsing or embedded clients.
    }
  })

  function setAppearance(value: ReaderTypography) {
    appearance.value = value
    try {
      writeReaderAppearance(window.localStorage, value)
      if ('caches' in window) void saveOfflineReaderTypography(value).catch(() => {
        // Blocked Cache Storage leaves the online preference usable.
      })
    } catch {
      // The open reader can still use the choice.
    }
  }

  return { appearance, setAppearance }
}
