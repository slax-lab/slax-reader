import type { BookmarkTranslationLanguage, BookmarkTranslationSourceLanguage } from '@slax-reader/contracts/bookmark-translation'
import { generalInstruction } from './bookmarkTranslationPrompts/general'
import { englishToChinese } from './bookmarkTranslationPrompts/englishToChinese'
import { japaneseToChinese } from './bookmarkTranslationPrompts/japaneseToChinese'

type TranslationPrompt = {
  instruction: string
  cacheRevision?: string
}

type SourcePrompts = Partial<Record<BookmarkTranslationSourceLanguage, TranslationPrompt>>

const generalPrompts: Record<BookmarkTranslationLanguage, TranslationPrompt> = {
  en: { instruction: generalInstruction('English') },
  'zh-Hans': { instruction: generalInstruction('Simplified Chinese') }
}

const specializedPrompts: Partial<Record<BookmarkTranslationLanguage, SourcePrompts>> = {
  'zh-Hans': {
    en: englishToChinese,
    ja: japaneseToChinese
  }
}

export function selectBookmarkTranslationPrompt(target: BookmarkTranslationLanguage, source?: BookmarkTranslationSourceLanguage): TranslationPrompt {
  const specialized = source === undefined ? undefined : specializedPrompts[target]?.[source]
  return specialized ?? generalPrompts[target]
}
