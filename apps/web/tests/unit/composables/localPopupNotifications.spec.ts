import { readPopupNotifications } from '../../../app/composables/bookmark/localPopupNotifications'
import type { PowerSyncDatabase } from '@powersync/web'
import { expect, test } from 'vitest'

// Node 22 omits SQLite from builtinModules; load it directly instead of bundling it.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')

test('returns every eligible reminder identity without changing the display limits', async () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    sqlite.exec(`
      CREATE TABLE sr_user_bookmark (id TEXT, type INTEGER, created_at TEXT, deleted_at TEXT, metadata TEXT, alias_title TEXT);
      CREATE TABLE sr_user_collection (id TEXT, collection_code TEXT, display_name TEXT, avatar TEXT, description TEXT, owner_id TEXT, type INTEGER, status INTEGER, updated_at TEXT, translations TEXT);
      CREATE TABLE sr_user_collection_subscriber (collection_id TEXT, subscription_end_time TEXT, created_at TEXT, is_cancelled INTEGER, last_read_at TEXT, updated_at TEXT);
      CREATE TABLE sr_collection_bookmark (owner_id TEXT, starred_at TEXT, metadata TEXT);
    `)
    const addCollection = sqlite.prepare('INSERT INTO sr_user_collection VALUES (?, ?, ?, NULL, NULL, ?, 1, 1, NULL, NULL)')
    const subscribe = sqlite.prepare('INSERT INTO sr_user_collection_subscriber VALUES (?, NULL, NULL, 0, NULL, NULL)')
    const addArticle = sqlite.prepare('INSERT INTO sr_collection_bookmark VALUES (?, ?, ?)')
    for (const day of [1, 2, 3]) {
      const code = `feed-${day}`
      addCollection.run(code, code, code, code)
      subscribe.run(code)
      addArticle.run(code, `2026-12-0${day} 12:00:00`, JSON.stringify({ bookmark: { published_at: `2026-12-0${day}T12:00:00` } }))
    }
    const addSave = sqlite.prepare('INSERT INTO sr_user_bookmark VALUES (?, 0, ?, NULL, ?, ?)')
    addSave.run('latest', '2026-12-06 12:00:00', '{"bookmark":{"status":"success"}}', 'Latest')
    addSave.run('previously-pending', '2026-11-30 12:00:00', '{"bookmark":{"status":"success"}}', 'Old save')
    addSave.run('processing', '2026-12-06 12:00:00', '{"bookmark":{"status":"pending"}}', 'Pending')
    addSave.run('dismissed', '2026-12-06 12:00:00', '{"bookmark":{"status":"success"}}', 'Dismissed')
    const db = {
      readTransaction: (read: (tx: { getAll: (sql: string, params?: string[]) => unknown[] }) => unknown) => read({
        getAll: (sql, params = []) => sqlite.prepare(sql).all(...params)
      })
    } as unknown as PowerSyncDatabase

    const result = await readPopupNotifications(db, {
      inboxSeenAt: Date.parse('2026-12-01T00:00:00Z'), pendingAtInboxIds: ['previously-pending'], dismissedIds: ['dismissed']
    })
    expect(result.subscriptions.map(item => item.id)).toEqual(['feed-3', 'feed-2'])
    expect(result.saves.map(item => item.id)).toEqual(['latest'])
    expect(result.candidates).toHaveLength(5)
    expect(result.candidates).toEqual(expect.arrayContaining([
      { kind: 'subscription', id: 'feed-1', throughAt: '2026-12-01T12:00:00.000Z' },
      { kind: 'save', id: 'latest' },
      { kind: 'save', id: 'previously-pending' }
    ]))
  } finally {
    sqlite.close()
  }
})
