import { toUtcDate } from '@/utils/date'

import { hasUnread, type LocalCollectionRow, SUBSCRIBED_SQL } from '@/composables/bookmark/useLocalCollections'
import type { PopupBookmarkCheckpoint, PopupSaveNotification, PopupSaveState, PopupSubscriptionNotification } from '@commons/frontend-types/frontend'
import type { PowerSyncDatabase } from '@powersync/web'

const STATUS = "JSON_EXTRACT(metadata, '$.bookmark.status')"
export const POPUP_BOOKMARK_READABLE_SQL = `(COALESCE(type, 0) <> 1 AND
  (COALESCE(${STATUS}, '') = 'success' OR
    (type = 2 AND COALESCE(JSON_EXTRACT(metadata, '$.pdf_document_id'), '') <> '')))`

/** The Inbox as shown now: readable saves up to seenAt are seen, and unfinished ones stay eligible once readable. */
export async function readPopupInboxCheckpoint(db: PowerSyncDatabase, userKey: string): Promise<PopupBookmarkCheckpoint> {
  return db.readTransaction(async tx => {
    const latest = await tx.getOptional<{ created_at: string | null }>(
      `SELECT MAX(created_at) AS created_at FROM sr_user_bookmark WHERE deleted_at IS NULL AND ${POPUP_BOOKMARK_READABLE_SQL}`
    )
    const pending = await tx.getAll<{ id: string }>(
      `SELECT id FROM sr_user_bookmark WHERE deleted_at IS NULL AND NOT ${POPUP_BOOKMARK_READABLE_SQL} AND ${STATUS} IN ('pending', 'pending_retry', 'parseing')`
    )
    const newest = latest?.created_at ? toUtcDate(latest.created_at).getTime() : 0
    return { userKey, seenAt: Math.max(Date.now(), Number.isFinite(newest) ? newest : 0), pendingIds: pending.map(row => row.id) }
  })
}

export async function readPopupNotifications(db: PowerSyncDatabase, state: PopupSaveState) {
  return db.readTransaction(async tx => {
    const collections = await tx.getAll<LocalCollectionRow>(SUBSCRIBED_SQL)
    const subscriptions: PopupSubscriptionNotification[] = collections
      .filter(row => row.status === 1 && row.code && hasUnread(row.last_read_at, row.latest_article_at))
      .map(row => ({
        kind: 'subscription' as const,
        id: row.code!,
        title: row.name ?? '',
        throughAt: toUtcDate(row.latest_article_at!).toISOString()
      }))
      .sort((a, b) => b.throughAt.localeCompare(a.throughAt) || a.id.localeCompare(b.id))
      .slice(0, 2)
    const saveLimit = subscriptions.length ? 1 : 2
    const saves = await tx.getAll<PopupSaveNotification>(
      `SELECT 'save' AS kind, id,
          COALESCE(NULLIF(alias_title, ''), NULLIF(JSON_EXTRACT(metadata, '$.bookmark.title'), ''),
            JSON_EXTRACT(metadata, '$.bookmark.target_url'), '') AS title
       FROM sr_user_bookmark
       WHERE deleted_at IS NULL AND ${POPUP_BOOKMARK_READABLE_SQL}
         AND (julianday(created_at) > julianday(?) OR id IN (SELECT value FROM json_each(?)))
         AND id NOT IN (SELECT value FROM json_each(?))
       ORDER BY julianday(created_at) DESC, id
       LIMIT ?`,
      [new Date(state.inboxSeenAt).toISOString(), JSON.stringify(state.pendingAtInboxIds), JSON.stringify(state.dismissedIds), saveLimit]
    )
    return { subscriptions, saves }
  })
}
