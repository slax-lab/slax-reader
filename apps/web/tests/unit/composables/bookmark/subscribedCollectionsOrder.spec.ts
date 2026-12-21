import { SUBSCRIBED_SQL } from '../../../../app/composables/bookmark/useLocalCollections'
import { expect, test } from 'vitest'

// Node 22 omits SQLite from builtinModules; load it directly instead of bundling it.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')

test('orders subscribed collections by their newest article publication time, empty ones last', () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    sqlite.exec(`
      CREATE TABLE sr_user_collection (id TEXT, collection_code TEXT, display_name TEXT, avatar TEXT, description TEXT, owner_id TEXT, type INTEGER, status INTEGER, updated_at TEXT, translations TEXT);
      CREATE TABLE sr_user_collection_subscriber (collection_id TEXT, subscription_end_time TEXT, created_at TEXT, is_cancelled INTEGER, last_read_at TEXT, updated_at TEXT);
      CREATE TABLE sr_collection_bookmark (owner_id TEXT, starred_at TEXT, metadata TEXT);
    `)
    const addCollection = sqlite.prepare('INSERT INTO sr_user_collection VALUES (?, ?, ?, NULL, NULL, ?, 1, 1, NULL, NULL)')
    const subscribe = sqlite.prepare('INSERT INTO sr_user_collection_subscriber VALUES (?, NULL, ?, 0, NULL, ?)')
    const addArticle = sqlite.prepare('INSERT INTO sr_collection_bookmark VALUES (?, ?, ?)')
    const published = (at: string) => JSON.stringify({ bookmark: { published_at: at } })
    for (const code of ['backfilled', 'newest', 'opened', 'empty']) addCollection.run(code, code, code, code)
    // Opening a collection only touches its subscription row; it must not move the collection forward.
    subscribe.run('backfilled', '2026-10-01', '2026-10-01')
    subscribe.run('newest', '2026-10-02', '2026-10-02')
    subscribe.run('opened', '2026-10-03', '2026-12-08')
    subscribe.run('empty', '2026-10-04', '2026-10-04')
    addArticle.run('backfilled', '2026-12-08 09:00:00', published('2026-06-01T00:00:00'))
    addArticle.run('newest', '2026-12-01 09:00:00', published('2026-12-01T00:00:00'))
    addArticle.run('opened', '2026-11-16 09:00:00', published('2026-11-15T00:00:00'))

    const rows = sqlite.prepare(SUBSCRIBED_SQL).all() as Array<{ code: string }>
    expect(rows.map(row => row.code)).toEqual(['newest', 'opened', 'backfilled', 'empty'])
  } finally {
    sqlite.close()
  }
})
