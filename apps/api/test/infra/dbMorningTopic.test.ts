import { describe, expect, test } from 'vitest'
import { PrismaClient } from '@prisma/hyperdrive-client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import { MorningTopicRepo } from '@/infra/repository/dbMorningTopic'

const url = process.env.FORK_TEST_DATABASE_URL
// Runs against a disposable database with the repository migrations applied; every change is rolled back
const describeSql = url ? describe : describe.skip

describe('MorningTopicRepo without publishers', () => {
  test('returns nothing and makes no query', async () => {
    const repo = new MorningTopicRepo(() => {
      throw new Error('queried')
    })
    expect(await repo.getCandidates([], new Date(), new Date(), 10)).toEqual([])
  })
})

describeSql('MorningTopicRepo on PostgreSQL', () => {
  const PUBLISHER = 910001
  const READER = 910002
  const HOUR = 3_600_000
  const ago = (hours: number) => new Date(Date.now() - hours * HOUR)

  class Rollback extends Error {}

  async function withRepo(run: (repo: MorningTopicRepo, sql: (text: string, ...values: unknown[]) => Promise<unknown>) => Promise<void>) {
    const pool = new Pool({ connectionString: url, max: 1 })
    const client = new PrismaClient({ adapter: new PrismaPg(pool) })
    try {
      await client.$transaction(async tx => {
        const sql = (text: string, ...values: unknown[]) => tx.$executeRawUnsafe(text, ...values)
        for (const [id, email] of [
          [PUBLISHER, 'publisher@example.test'],
          [READER, 'reader@example.test']
        ])
          await sql(`INSERT INTO sr_user (id, email, lang, last_login_at, created_at) VALUES ($1, $2, 'en', now(), now())`, id, email)
        await sql(`DELETE FROM sr_user_collection WHERE owner_id = $1`, PUBLISHER)
        await sql(
          `INSERT INTO sr_user_collection (owner_id, collection_code, display_name, status, created_at, updated_at) VALUES ($1, 'morning-topic-test', 'Test', 1, now(), now())`,
          PUBLISHER
        )
        await run(new MorningTopicRepo(() => tx as unknown as PrismaClient), sql)
        throw new Rollback()
      })
    } catch (error) {
      if (!(error instanceof Rollback)) throw error
    } finally {
      await client.$disconnect()
    }
  }

  interface Seed {
    id: number
    userId?: number
    published?: Date
    saved?: Date
    title?: string
    alias?: string
    starred?: boolean
    deleted?: boolean
    type?: number
    privateUser?: number
    moderation?: number
  }

  async function seed(sql: (text: string, ...values: unknown[]) => Promise<unknown>, row: Seed) {
    await sql(
      `INSERT INTO sr_bookmark (id, title, target_url, site_name, byline, content_md_key, status, private_user, moderation_result, created_at, updated_at, published_at)
       VALUES ($1, $2, $3, 'Site', 'Author', $4, 'success', $5, $6, now(), now(), $7)`,
      row.id,
      row.title ?? `title-${row.id}`,
      `https://example.test/${row.id}`,
      `text/body/${row.id}.txt`,
      row.privateUser ?? 0,
      row.moderation ?? 0,
      row.published ?? ago(1)
    )
    await sql(
      `INSERT INTO sr_user_bookmark (user_id, bookmark_id, alias_title, is_starred, starred_at, type, created_at, updated_at, deleted_at)
       VALUES ($1, $2, $3, $4, now(), $5, $6, now(), $7)`,
      row.userId ?? PUBLISHER,
      row.id,
      row.alias ?? '',
      row.starred ?? true,
      row.type ?? 0,
      row.saved ?? ago(1),
      row.deleted ? new Date() : null
    )
  }

  test('reads only recent readable members, newest first', async () => {
    await withRepo(async (repo, sql) => {
      await seed(sql, { id: 920001, published: ago(5), alias: 'Renamed' })
      await seed(sql, { id: 920002, published: ago(2) })
      await seed(sql, { id: 920003, published: ago(80) })
      await seed(sql, { id: 920004, published: ago(-1) })
      await seed(sql, { id: 920005, starred: false })
      await seed(sql, { id: 920006, deleted: true })
      await seed(sql, { id: 920007, privateUser: READER })
      await seed(sql, { id: 920008, moderation: 1 })
      await seed(sql, { id: 920009, userId: READER })
      const rows = await repo.getCandidates([PUBLISHER], ago(72), ago(0), 10)
      expect(rows.map(row => row.bookmarkId)).toEqual([920002, 920001])
      expect(rows[1]).toMatchObject({ userId: PUBLISHER, title: 'Renamed', url: 'https://example.test/920001', byline: 'Author', textKey: 'text/body/920001.txt' })
      expect(Date.now() - Date.parse(rows[0].publishedAt)).toBeLessThan(3 * HOUR)
      expect((await repo.getCandidates([PUBLISHER], ago(72), ago(3), 10)).map(row => row.bookmarkId)).toEqual([920001])
      expect((await repo.getCandidates([PUBLISHER], ago(72), ago(0), 1)).map(row => row.bookmarkId)).toEqual([920002])
    })
  })

  test('reads only the live articles that the reader saved recently, newest first', async () => {
    await withRepo(async (repo, sql) => {
      await seed(sql, { id: 920011, userId: READER, saved: ago(48), starred: false })
      await seed(sql, { id: 920012, userId: READER, saved: ago(24), alias: 'Mine' })
      await seed(sql, { id: 920013, userId: READER, saved: ago(91 * 24) })
      await seed(sql, { id: 920014, userId: READER, deleted: true })
      await seed(sql, { id: 920015, userId: READER, type: 1 })
      await seed(sql, { id: 920016 })
      expect(await repo.getRecentSaves(READER, ago(90 * 24), 10)).toEqual([
        { bookmarkId: 920012, title: 'Mine', url: 'https://example.test/920012' },
        { bookmarkId: 920011, title: 'title-920011', url: 'https://example.test/920011' }
      ])
      expect(await repo.getRecentSaves(READER, ago(90 * 24), 1)).toHaveLength(1)
    })
  })

  test('returns the reader, and nothing for a deleted or unknown account', async () => {
    await withRepo(async (repo, sql) => {
      expect(await repo.getReader(READER)).toEqual({ email: 'reader@example.test', lang: 'en' })
      expect(await repo.getReader(919999)).toBeNull()
      await sql(`UPDATE sr_user SET deleted_at = now() WHERE id = $1`, READER)
      expect(await repo.getReader(READER)).toBeNull()
    })
  })
})
