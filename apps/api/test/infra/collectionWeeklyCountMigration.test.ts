import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { discoveryWeekStart } from '../../src/utils/discoveryRanking'

const migration = readFileSync(new URL('../../prisma/pg_migrations/20261208000000_add_collection_weekly_count/migration.sql', import.meta.url), 'utf8')

let pg: PGlite

const stats = async () =>
  (
    await pg.query<{ starred_count: number; last_weekly_count: number; current: boolean }>(
      `SELECT starred_count, last_weekly_count, COALESCE(last_weekly_at >= "sr_collection_week_start"(), false) AS current FROM sr_user_collection_stats WHERE owner_id = 2`
    )
  ).rows[0]

beforeAll(async () => {
  pg = new PGlite()
  // The minimal shape the trigger functions touch, with the triggers earlier migrations attach to them
  await pg.exec(`
    CREATE TABLE sr_user_collection (id int PRIMARY KEY, owner_id int, status int DEFAULT 1);
    CREATE TABLE sr_user_collection_stats (collection_id int UNIQUE, owner_id int UNIQUE, starred_count int NOT NULL DEFAULT 0,
      last_modified_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE sr_user_bookmark_stats (bookmark_uuid text UNIQUE, comment_count int, first_comment text, collection_id int, owner_id int, created_at timestamp(3));
    CREATE TABLE sr_user_bookmark (id int PRIMARY KEY, uuid text, user_id int, bookmark_id int, is_starred boolean DEFAULT true,
      deleted_at timestamp(3), archive_status int DEFAULT 0, archived_at timestamp(3), starred_at timestamp(3), created_at timestamp(3) DEFAULT (now() AT TIME ZONE 'UTC'));
    INSERT INTO sr_user_collection VALUES (20, 2, 1), (30, 3, 0);
    INSERT INTO sr_user_collection_stats(collection_id, owner_id, starred_count) VALUES (20, 2, 3), (30, 3, 0);
    INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id, starred_at) VALUES
      (1, 'old', 2, 1, now() AT TIME ZONE 'UTC' - interval '30 days'),
      (2, 'this-week', 2, 2, "week"()),
      (3, 'inserted-starred', 2, 3, NULL);
  `.replace('"week"()', `(date_trunc('week', now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'UTC' + interval '1 minute'`))
  await pg.exec(migration)
  await pg.exec(`
    CREATE TRIGGER sr_user_collection_stats_starred_insert AFTER INSERT ON sr_user_bookmark
      REFERENCING NEW TABLE AS inserted_bookmarks FOR EACH STATEMENT EXECUTE FUNCTION sr_user_collection_stats_after_bookmark_insert();
    CREATE TRIGGER trigger_user_bookmark_before_update BEFORE UPDATE OF is_starred, archive_status, deleted_at, user_id ON sr_user_bookmark
      FOR EACH ROW EXECUTE FUNCTION trigger_user_bookmark_before_update();
    CREATE TRIGGER sr_user_bookmark_stats_delete_with_bookmark AFTER DELETE ON sr_user_bookmark
      REFERENCING OLD TABLE AS deleted_bookmarks FOR EACH STATEMENT EXECUTE FUNCTION sr_user_bookmark_stats_delete_with_bookmark();
  `)
})

afterAll(async () => {
  await pg.close()
})

describe('Collection weekly count migration', () => {
  test('adds the Prisma-backed columns and backfills open Collections from this week only', async () => {
    expect(migration).toContain('ADD COLUMN "last_weekly_at" TIMESTAMP(3),\nADD COLUMN "last_weekly_count" INTEGER NOT NULL DEFAULT 0;')
    // The member starred this week and the one inserted starred this week without starred_at; not the 30-day-old one
    expect(await stats()).toEqual({ starred_count: 3, last_weekly_count: 2, current: true })
    const closed = (await pg.query<{ last_weekly_count: number }>(`SELECT last_weekly_count FROM sr_user_collection_stats WHERE owner_id = 3`)).rows[0]
    expect(closed.last_weekly_count).toBe(0)
  })

  test('starts the week on Monday in Asia/Shanghai', async () => {
    const { start } = (await pg.query<{ start: string }>(`SELECT to_char("sr_collection_week_start"() + interval '8 hours', 'ID HH24:MI') AS start`)).rows[0]
    expect(start).toBe('1 00:00')
    // Discover reads the stored count against the same week start
    const { utc } = (await pg.query<{ utc: string }>(`SELECT to_char("sr_collection_week_start"(), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS utc`)).rows[0]
    expect(Date.parse(utc)).toBe(discoveryWeekStart(Date.now()))
  })
})

describe('Collection weekly count triggers', () => {
  // Restores the three fixture members and their stats; starred_at is not a trigger column, so resetting it fires nothing
  beforeEach(async () => {
    await pg.exec(`
      DELETE FROM sr_user_bookmark WHERE id >= 10;
      UPDATE sr_user_bookmark SET is_starred = true, deleted_at = NULL, user_id = 2 WHERE id <= 3;
      UPDATE sr_user_bookmark SET starred_at = CASE id
        WHEN 1 THEN now() AT TIME ZONE 'UTC' - interval '30 days'
        WHEN 2 THEN "sr_collection_week_start"() + interval '1 minute'
      END WHERE id <= 3;
      UPDATE sr_user_collection_stats SET starred_count = 3, last_weekly_count = 2, last_weekly_at = now() AT TIME ZONE 'UTC' WHERE owner_id = 2;
    `)
  })

  test('adds inserted and newly starred members and removes only members added this week', async () => {
    await pg.exec(`INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id) VALUES (10, 'a', 2, 10), (11, 'b', 2, 11), (12, 'c', 9, 12)`)
    expect(await stats()).toMatchObject({ starred_count: 5, last_weekly_count: 4 })

    await pg.exec(`INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id, is_starred) VALUES (13, 'd', 2, 13, false)`)
    await pg.exec(`UPDATE sr_user_bookmark SET is_starred = true WHERE id = 13`)
    expect(await stats()).toMatchObject({ starred_count: 6, last_weekly_count: 5 })

    await pg.exec(`UPDATE sr_user_bookmark SET is_starred = false WHERE id = 1`)
    expect(await stats()).toMatchObject({ starred_count: 5, last_weekly_count: 5 })

    await pg.exec(`UPDATE sr_user_bookmark SET deleted_at = now() WHERE id = 10`)
    expect(await stats()).toMatchObject({ starred_count: 4, last_weekly_count: 4 })

    await pg.exec(`DELETE FROM sr_user_bookmark WHERE id IN (11, 13)`)
    expect(await stats()).toMatchObject({ starred_count: 2, last_weekly_count: 2 })
  })

  test('restarts a count left from an earlier week instead of adding to it', async () => {
    await pg.exec(`UPDATE sr_user_collection_stats SET last_weekly_count = 9, last_weekly_at = "sr_collection_week_start"() - interval '1 day' WHERE owner_id = 2`)
    expect(await stats()).toMatchObject({ last_weekly_count: 9, current: false })

    await pg.exec(`UPDATE sr_user_bookmark SET is_starred = false WHERE id = 2`)
    expect(await stats()).toMatchObject({ last_weekly_count: 9, current: false })

    await pg.exec(`INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id) VALUES (10, 'a', 2, 10)`)
    expect(await stats()).toMatchObject({ last_weekly_count: 1, current: true })
  })

  test('does not count a member restored or inserted with an added time before this week', async () => {
    await pg.exec(`INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id, starred_at) VALUES (10, 'imported', 2, 10, now() AT TIME ZONE 'UTC' - interval '20 days')`)
    expect(await stats()).toMatchObject({ starred_count: 4, last_weekly_count: 2 })

    await pg.exec(`UPDATE sr_user_bookmark SET deleted_at = now() WHERE id = 1`)
    await pg.exec(`UPDATE sr_user_bookmark SET deleted_at = NULL WHERE id = 1`)
    expect(await stats()).toMatchObject({ starred_count: 4, last_weekly_count: 2 })
  })

  test('moves a member between owners', async () => {
    await pg.exec(`INSERT INTO sr_user_collection_stats(collection_id, owner_id) VALUES (40, 4) ON CONFLICT DO NOTHING`)
    await pg.exec(`UPDATE sr_user_bookmark SET user_id = 4 WHERE id = 2`)
    expect(await stats()).toMatchObject({ starred_count: 2, last_weekly_count: 1 })
    const moved = (await pg.query<{ starred_count: number; last_weekly_count: number }>(`SELECT starred_count, last_weekly_count FROM sr_user_collection_stats WHERE owner_id = 4`)).rows[0]
    expect(moved).toEqual({ starred_count: 1, last_weekly_count: 1 })
  })
})
