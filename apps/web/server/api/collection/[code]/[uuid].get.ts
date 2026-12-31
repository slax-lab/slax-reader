import { loadCollection } from '../../../utils/loadCollection'
import { loadContent } from '../../../utils/loadContent'

import type { SnapshotBookmarkDetail, SnapshotMetadata } from '@commons/frontend-types/models'
import type { ShareCollectionInfo, ShareCollectionItem } from '@slax-reader/contracts/collections'
import { createError, defineEventHandler, setResponseHeader } from 'h3'

export type ReaderCollection = Omit<ShareCollectionInfo, 'list' | 'bookmark_count'> & {
  articles: (Pick<ShareCollectionItem, 'bookmark_uuid' | 'title' | 'title_translations' | 'published_at'> & { source: string })[]
}

export interface CollectionDocument {
  collection: ReaderCollection
  article: Omit<SnapshotBookmarkDetail, 'marks'>
}

export default defineEventHandler(async (event): Promise<CollectionDocument> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { code, uuid } = event.context.params ?? {}
  if (!code || !uuid) throw createError({ statusCode: 404 })
  const collection = await loadCollection(event, code, 'reader') as ReaderCollection
  if (collection.status !== 1 || !collection.articles?.some(item => item.bookmark_uuid === uuid)) {
    throw createError({ statusCode: 404, message: 'article not found in collection' })
  }
  const { metadata, body } = await loadContent(event, uuid, { collection })
  if (!body?.trim()) throw createError({ statusCode: 404, message: 'article unavailable' })
  delete metadata.content_key
  return { collection, article: { ...metadata as SnapshotMetadata, content: body } }
})
