import { isAlreadyInTranslationLanguage } from './snapshotTranslationLanguage'
import type { BookmarkTranslationLanguage } from '@slax-reader/contracts/bookmark-translation'

self.onmessage = (event: MessageEvent<{
  request: number
  language: BookmarkTranslationLanguage
  targets: { id: string; source: string; hints: string[] }[]
}>) => {
  const { request, language, targets } = event.data
  const locale = new Intl.Locale(language)
  const skipped = targets.filter(unit => isAlreadyInTranslationLanguage(unit.source, unit.hints, locale)).map(unit => unit.id)
  self.postMessage({ request, skipped })
}
self.postMessage({ ready: true })
