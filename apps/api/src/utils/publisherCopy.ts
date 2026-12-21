import type { PublicTranslations, PublisherCopyRequest } from '@slax-reader/contracts/collections'
import { ErrorParam } from '../const/err'
import { decodeEntities } from './discoveryRanking'

type StoredCopy = { source: string; values: PublicTranslations }
export type StoredCollectionCopy = Partial<Record<'display_name' | 'description', StoredCopy>>

function current(source: string, stored: unknown) {
  const copy = stored as StoredCopy | null
  return copy && copy.source === source ? copy.values : undefined
}

export function headlineSource(alias: string | null | undefined, title: string) {
  return alias?.trim() ? alias : title
}

export function headlineCopy(item: { alias_title?: string | null; title?: string | null; title_translations?: unknown }) {
  if (!item.title_translations) return {}
  const title_translations = current(headlineSource(item.alias_title, item.title || ''), item.title_translations)
  return title_translations ? { title_translations } : {}
}

export function collectionCopy(item: { display_name: string; description: string; translations?: unknown }) {
  const stored = item.translations as StoredCollectionCopy | null
  const display_name = current(item.display_name, stored?.display_name)
  const description = current(item.description, stored?.description)
  return display_name || description ? { translations: { display_name, description } } : {}
}

export function mergeCopy(raw: string, stored: unknown, request: PublisherCopyRequest): StoredCopy {
  const source = request.field === 'title' ? decodeEntities(raw) : raw
  const values = { ...current(raw, stored) }
  if (request.values === undefined) return { source, values }
  if (!source.trim() || source !== request.source || !request.values || typeof request.values !== 'object' || Array.isArray(request.values) || !Object.keys(request.values).length)
    throw ErrorParam()
  for (const [lang, text] of Object.entries(request.values)) {
    if ((lang !== 'zh' && lang !== 'en') || typeof text !== 'string' || !text.trim() || text.length > (request.field === 'description' ? 4096 : 1024) || /<[^>]+>/.test(text))
      throw ErrorParam()
    values[lang] = text.trim()
  }
  return { source, values }
}
