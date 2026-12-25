import { detectSnapshotTranslationSourceLanguage, isAlreadyInTranslationLanguage } from './snapshotTranslationLanguage'
import type { BookmarkTranslationLanguage } from '@slax-reader/contracts/bookmark-translation'

self.onmessage = (event: MessageEvent<{
  request: number
  language: BookmarkTranslationLanguage
  targets: { id: string; source: string; hints: string[] }[]
}>) => {
  const { request, language, targets } = event.data
  const locale = new Intl.Locale(language)
  const skipped: string[] = []
  const sourceLanguages = Object.fromEntries(targets.flatMap(({ id, source, hints }) => {
    if (isAlreadyInTranslationLanguage(source, hints, locale)) {
      skipped.push(id)
      return []
    }
    const sourceLanguage = language === 'zh-Hans' ? detectSnapshotTranslationSourceLanguage(source, hints) : undefined
    return sourceLanguage ? [[id, sourceLanguage]] : []
  }))
  self.postMessage({ request, skipped, sourceLanguages })
}
self.postMessage({ ready: true })
