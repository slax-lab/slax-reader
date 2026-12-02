import { saveOfflineReaderTypography } from '~/offline/public-reader'
import { defaultReaderTypography, resolveReaderTypography, type ReaderTypography } from '~/utils/readerTypography'

const sizeKey = 'slax:reader-text-size'
const typefaceKey = 'slax:reader-typeface'

export function hasReaderProse(detail?: { content?: string | null; pdf?: unknown; type?: unknown } | null) {
  const content = detail?.content?.trimStart()
  return Boolean(content && !detail?.pdf && detail?.type !== 'pdf' && !content.startsWith('<slax-photo-swipe-topic'))
}

export function readReaderAppearance(storage: Pick<Storage, 'getItem'>): ReaderTypography {
  return resolveReaderTypography(storage.getItem(sizeKey), storage.getItem(typefaceKey))
}

export function writeReaderAppearance(storage: Pick<Storage, 'setItem' | 'removeItem'>, appearance: ReaderTypography) {
  if (appearance.size === 'standard') storage.removeItem(sizeKey)
  else storage.setItem(sizeKey, appearance.size)
  if (appearance.typeface === 'original') storage.removeItem(typefaceKey)
  else storage.setItem(typefaceKey, appearance.typeface)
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
