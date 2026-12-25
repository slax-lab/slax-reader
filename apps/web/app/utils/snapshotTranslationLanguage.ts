/// <reference lib="es2022.intl" />

import { simplifiedOnly, traditionalOnly } from './snapshotTranslationScriptData'
import type { BookmarkTranslationSourceLanguage } from '@slax-reader/contracts/bookmark-translation'
import { eld } from 'eld/extrasmall'

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' })
const wordPattern = /\p{L}+(?:['’]\p{L}+)*/gu
const letters = /\p{L}/gu

function detectionText(source: string) {
  return source
    .replace(/⟦[CL]\d+⟧/gu, ' ')
    .replace(/⟦[^⟧]+⟧/gu, '')
    .replace(/\b(?:https?:\/\/|www\.)[^\s<>"']+/giu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
}

function isReliableLanguage(text: string, language: string) {
  const result = eld.detect(text)
  return result.language === language && result.isReliable()
}

function isUncertainEnglish(fragment: string) {
  const text = detectionText(fragment)
  const count = text.match(wordPattern)?.length ?? 0
  return count >= 2 && count <= 18 && (text.match(letters)?.length ?? 0) >= 4 && !isReliableLanguage(text, 'en')
}

function isForeignEnglishFragment(fragment: string[], position: 'edge' | 'interior' | 'short') {
  const phrase = fragment.join(' ')
  const canUseScores = phrase.length >= 9
  if (position === 'interior' && (!canUseScores || fragment.every(word => /^\p{Lu}/u.test(word)))) return false
  const result = eld.detect(phrase)
  if (result.language !== 'es' && result.language !== 'fr') return false
  const reliable = result.isReliable()
  if (position === 'edge' && reliable) return true
  // Short sentences opt in only on strong evidence from both Spanish and Portuguese.
  if (!canUseScores || (position === 'short' && reliable)) return false
  const count = fragment.length
  const scores = result.getScores()
  if (!reliable && (count !== 2 || result.language !== 'es' || scores.en === undefined)) return false
  // Phrases shared by Spanish and Portuguese can still both score well above English.
  const score = reliable ? scores[result.language] ?? 0 : Math.min(scores.es ?? 0, scores.pt ?? 0)
  const minimum = !reliable || (count === 2 && scores.en === undefined) ? 0.8 : 0.77
  return score >= minimum && score - (scores.en ?? 0) >= 0.2
}

function englishSentenceHasForeignPhrase(sentence: string) {
  const words = sentence.match(wordPattern) ?? []
  if (words.length < 5) {
    return words.some((_, start) => start + 1 < words.length && isForeignEnglishFragment(words.slice(start, start + 2), 'short'))
  }
  for (const count of [2, 3, 4]) {
    if (isForeignEnglishFragment(words.slice(0, count), 'edge') || isForeignEnglishFragment(words.slice(-count), 'edge')) return true
  }
  for (const count of [3, 4, 2]) {
    for (let start = 1; start + count < words.length; start++) {
      if (isForeignEnglishFragment(words.slice(start, start + count), 'interior')) return true
    }
  }
  return false
}

function isEnglish(text: string, source: string) {
  const characters = text.match(letters) ?? []
  if (characters.length < 24 || characters.some(character => !/\p{Script_Extensions=Latin}/u.test(character))) return false
  // These characters may also occur in borrowed English words. Keep the paragraph when uncertain.
  if (/[àâäçéèêëîïôöùûüÿœæñáíóú¿¡]/iu.test(text)) return false

  for (const match of text.matchAll(/“([^“”]+)”|«([^«»]+)»|"([^"]+)"|‘((?:[^‘’]|’(?=\p{L}))+?)’(?!\p{L})|\(([^()]+)\)/gu)) {
    const fragment = match.slice(1).find(Boolean)!
    if (isUncertainEnglish(fragment)) return false
  }
  for (const match of text.matchAll(/(?:^|[\s(])'((?:[^'\n]|'(?=\p{L}))+?)'(?!\p{L})/gu)) {
    if (isUncertainEnglish(match[1]!)) return false
  }
  for (const match of source.matchAll(/⟦(I\d+)⟧(.*?)⟦\/\1⟧/gu)) {
    if (isUncertainEnglish(match[2]!)) return false
  }

  for (const { segment } of sentences.segment(text)) {
    if ((segment.match(letters)?.length ?? 0) >= 16) {
      if (!isReliableLanguage(segment, 'en')) return false
    } else if (isUncertainEnglish(segment)) return false
    if (
      segment
        .split(/\s*[—–:;]\s*/u)
        .slice(1)
        .some(isUncertainEnglish) ||
      englishSentenceHasForeignPhrase(segment)
    )
      return false
  }
  return true
}

function isChinese(text: string, script: string | undefined) {
  const han = text.match(/\p{Script=Han}/gu) ?? []
  if (han.length < 12 || /[^\p{Script=Han}\p{Script_Extensions=Latin}]/u.test((text.match(letters) ?? []).join(''))) return false
  const expected = script === 'Hant' ? traditionalOnly : simplifiedOnly
  const opposite = script === 'Hant' ? simplifiedOnly : traditionalOnly
  const distinct = [...new Set(han)]
  if (distinct.some(character => opposite.has(character)) || distinct.filter(character => expected.has(character)).length < 2) return false
  const latinRuns = text.match(/[\p{Script_Extensions=Latin}]+(?:[ \t.,'’!?:;–—-]+[\p{Script_Extensions=Latin}]+)*/gu) ?? []
  return !latinRuns.some(run => {
    const words = run.match(wordPattern)?.length ?? 0
    if (words >= 4 && (run.match(letters)?.length ?? 0) >= 18) return true
    if (words < 2) return false
    const result = eld.detect(run)
    return !!result.language && result.language !== 'zh' && result.isReliable()
  })
}

export function detectSnapshotTranslationSourceLanguage(source: string, hints: readonly string[]): BookmarkTranslationSourceLanguage | undefined {
  const text = detectionText(source)
  if (!text) return
  const result = eld.detect(text)
  const { language } = result
  if ((language !== 'en' && language !== 'ja') || !result.isReliable()) return
  if (hints.some(hint => {
    const base = hint.trim().split(/[-_]/u, 1)[0]?.toLowerCase()
    return base && base !== language
  })) return
  if (language === 'en' && (text.match(letters) ?? []).some(letter => !/\p{Script_Extensions=Latin}/u.test(letter))) return
  if (language === 'ja' && !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return
  return language
}

export function isAlreadyInTranslationLanguage(source: string, hints: readonly string[], locale: Intl.Locale) {
  const { language } = locale
  if (language !== 'en' && language !== 'zh') return false
  const text = detectionText(source)
  if (!text || !isReliableLanguage(text, language)) return false

  // A publisher's language hint can prevent a skip, but visible text must confirm a match.
  const script = language === 'zh' ? locale.maximize().script : undefined
  if (language === 'zh' && script !== 'Hans' && script !== 'Hant') return false
  for (const raw of hints) {
    if (!raw?.trim()) continue
    const hint = raw.trim().replaceAll('_', '-')
    if (hint.split('-')[0]!.toLowerCase() !== language) return false
    if (language === 'zh' && hint.includes('-')) {
      try {
        if (new Intl.Locale(hint).maximize().script !== script) return false
      } catch (error) {
        if (!(error instanceof RangeError)) throw error
        return false
      }
    }
  }
  return language === 'en' ? isEnglish(text, source) : isChinese(text, script)
}
