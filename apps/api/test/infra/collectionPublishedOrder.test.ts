import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { Prisma, PrismaClient as HyperdrivePrismaClient } from '@prisma/hyperdrive-client'
import type { PrismaClient } from '@prisma/client'
import { CollectionRepo } from '../../src/infra/repository/dbCollection'
import { BookmarkRepo } from '../../src/infra/repository/dbBookmark'

let pg: PGlite
let collections: CollectionRepo
let bookmarks: BookmarkRepo

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(`
    CREATE TABLE sr_user (id int PRIMARY KEY, deleted_at timestamptz, snapshot_sharing boolean DEFAULT true);
    CREATE TABLE sr_bookmark (id int PRIMARY KEY, uuid text DEFAULT '', title text DEFAULT 'Article', host_url text DEFAULT '', target_url text DEFAULT '',
      site_name text DEFAULT '', content_icon text DEFAULT '', content_cover text DEFAULT '', content_word_count int DEFAULT 0, description text DEFAULT '',
      byline text DEFAULT '', status text DEFAULT 'success', moderation_result int DEFAULT 0, created_at timestamp DEFAULT now(), updated_at timestamp DEFAULT now(),
      published_at timestamp NOT NULL);
    CREATE TABLE sr_user_bookmark (id int PRIMARY KEY, uuid text, user_id int, bookmark_id int, title_translations jsonb, alias_title text DEFAULT '', is_starred boolean DEFAULT true,
      type int DEFAULT 0, deleted_at timestamp, created_at timestamp DEFAULT now(), starred_at timestamp);
    CREATE TABLE sr_user_bookmark_stats (bookmark_uuid text, comment_count int, first_comment jsonb);
    CREATE TABLE sr_bookmark_share (user_id int, bookmark_id int, is_enable boolean, show_line boolean, show_comment boolean, show_userinfo boolean);
    CREATE TABLE sr_user_collection (id int PRIMARY KEY, owner_id int, collection_code text, translations jsonb, display_name text DEFAULT 'C', description text DEFAULT '',
      status int DEFAULT 1, type int DEFAULT 1, updated_at timestamp DEFAULT now());
    CREATE TABLE sr_user_collection_subscriber (user_id int, collection_id int, is_deleted boolean DEFAULT false, is_cancelled boolean DEFAULT false,
      subscription_end_time timestamp DEFAULT now(), last_read_at timestamp, created_at timestamp, updated_at timestamp);

    INSERT INTO sr_user(id) VALUES (10),(20),(30),(40);
    INSERT INTO sr_user_collection(id, owner_id, collection_code) VALUES (1,10,'a'),(2,20,'b'),(3,30,'c'),(4,40,'empty');
    -- Collection 1 back-filled an old article today; collection 2 published the newest article long ago in starring terms.
    INSERT INTO sr_bookmark(id, published_at) VALUES (11,'2026-06-01'),(12,'2026-11-01'),(21,'2026-12-01'),(31,'2026-11-15');
    INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id, starred_at) VALUES
      (111,'u11',10,11,'2026-12-08'),(112,'u12',10,12,'2026-11-02'),(121,'u21',20,21,'2026-12-01'),(131,'u31',30,31,'2026-11-16');
    -- The reader opened collection 3 most recently, so its subscription row is the newest updated.
    UPDATE sr_user_collection SET translations = '{"display_name":{"source":"Notes","values":{"zh":"笔记"}}}' WHERE collection_code = 'b';
    INSERT INTO sr_user_collection_subscriber(user_id, collection_id, created_at, updated_at) VALUES
      (99,1,'2026-10-01','2026-10-01'),(99,2,'2026-10-02','2026-10-02'),(99,3,'2026-10-03','2026-12-08'),(99,4,'2026-10-04','2026-10-04');
  `)
  const prisma = { $queryRaw: async (query: Prisma.Sql) => (await pg.query(query.text, query.values)).rows } as unknown as HyperdrivePrismaClient
  collections = new CollectionRepo(() => prisma)
  bookmarks = new BookmarkRepo((() => ({})) as unknown as () => PrismaClient, () => prisma)
})

afterAll(async () => {
  await pg.close()
})

describe('collection order by original publication time', () => {
  test('subscribed collections follow their newest article publication time, empty ones last', async () => {
    const list = await collections.getUserCollectionSubscribeList(99, 1, 10)
    expect(list[0]?.translations).toEqual({ display_name: { source: 'Notes', values: { zh: '笔记' } } })
    expect(list.map(item => item.collection_code)).toEqual(['b', 'c', 'a', 'empty'])
  })

  test('the subscribed list is ordered before it is paginated', async () => {
    const first = await collections.getUserCollectionSubscribeList(99, 1, 1)
    const second = await collections.getUserCollectionSubscribeList(99, 2, 1)
    expect([...first, ...second].map(item => item.collection_code)).toEqual(['b', 'c'])
  })

  test('collection articles follow publication time, not starring time', async () => {
    const rows = await bookmarks.listUserStarBookmarksWithStatsByTargetUser(10, 0, 10, 10)
    expect(rows.map(row => row.bookmark_user_uuid)).toEqual(['u12', 'u11'])
  })

  test('the public directory and the single sitemap seed share the anonymous article filter', async () => {
    await pg.exec(`
      CREATE TABLE sr_user_collection_stats (collection_id int, starred_count int, last_modified_at timestamp);
      INSERT INTO sr_user(id, snapshot_sharing) VALUES (50, true), (60, false);
      INSERT INTO sr_user_collection(id, owner_id, collection_code) VALUES (5,50,'reader'), (6,60,'opt-in');
      INSERT INTO sr_user_collection_stats VALUES (1,9,NULL), (4,10,NULL), (5,20,NULL), (6,11,NULL);
      INSERT INTO sr_bookmark(id, published_at, host_url)
        SELECT i, '2026-07-01', 'example.org' FROM generate_series(51, 71) i;
      INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id)
        SELECT i, 'item-' || i, CASE WHEN i < 70 THEN 50 ELSE 60 END, i FROM generate_series(51, 71) i;
      UPDATE sr_user_bookmark SET deleted_at = now() WHERE id = 69;
      UPDATE sr_user_bookmark SET is_starred = false WHERE id = 68;
      UPDATE sr_user_bookmark SET type = 2 WHERE id = 67;
      UPDATE sr_user_bookmark SET type = 1 WHERE id = 66;
      UPDATE sr_bookmark SET moderation_result = 1 WHERE id = 65;
      UPDATE sr_bookmark SET status = 'failed' WHERE id = 64;
      INSERT INTO sr_bookmark_share(user_id, bookmark_id, is_enable) VALUES (50,63,false), (60,70,true);
    `)
    const items = await collections.listPublicArticles(50)
    expect(items.map(row => row.bookmark_uuid)).toEqual(Array.from({ length: 12 }, (_, i) => `item-${62 - i}`))
    expect(items[10]?.source).toBe('example.org')
    expect((await collections.listPublicArticles(60)).map(item => item.bookmark_uuid)).toEqual(['item-70'])
    const seeds = await collections.listActiveCollectionsWithLastModified()
    expect(Object.fromEntries(seeds.map(row => [row.collection_code, row.reader_uuid]))).toEqual({ reader: 'item-62', 'opt-in': 'item-70', empty: null })
  })
})
