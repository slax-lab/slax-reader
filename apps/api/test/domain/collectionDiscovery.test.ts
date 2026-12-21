import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { Prisma, type PrismaClient as HyperdrivePrismaClient } from '@prisma/hyperdrive-client'
import { ContentRecommendationService } from '../../src/domain/contentRecommendation'
import type { VectorMaintenanceService } from '../../src/domain/vectorMaintenance'
import { ContentRecommendationRepo } from '../../src/infra/repository/dbContentRecommendation'
import { articleVectorId, type ArticleVectorIdentity } from '../../src/utils/vectorMaintenanceTypes'
import { publisherUserIds } from '../../src/utils/publishedTime'
import { discoveryWeekStart } from '../../src/utils/discoveryRanking'

let pg: PGlite
let db: ContentRecommendationRepo

// Publishers 2, 3 and 4 own Collections 20, 30 and 40; reader 9 owns Collection 90; viewer 1 is signed in.
const PUBLISHERS = [2, 3, 4, 5, 6]

function vectors(patch: Partial<Record<keyof VectorMaintenanceService, unknown>> = {}) {
  return {
    readUser: vi.fn().mockResolvedValue(null),
    readCollections: vi.fn().mockImplementation(async (ids: number[]) => new Map(ids.map(id => [id, id === 30 ? [0, 1] : [1, 0]]))),
    readArticles: vi
      .fn()
      .mockImplementation(async (identities: ArticleVectorIdentity[]) => new Map(identities.map(identity => [articleVectorId(identity), identity.userId === 3 ? [0, 1] : [1, 0]]))),
    ...patch
  } as unknown as VectorMaintenanceService
}

async function members(ownerId: number, firstId: number, count: number, options: { addedDaysAgo?: number; publishedDaysAgo?: number } = {}) {
  const added = options.addedDaysAgo ?? 1
  const published = options.publishedDaysAgo ?? added
  const rows = Array.from({ length: count }, (_, index) => firstId + index)
  await pg.exec(`
    INSERT INTO sr_bookmark(id, title, target_url, site_name, description, content_cover, published_at) VALUES
      ${rows.map(id => `(${id}, 'Article ${id}', 'https://example.com/${id}', 'Example', 'Excerpt ${id}', 'https://img.example.com/${id}.jpg', now() - interval '${published} days' - interval '${id} minutes')`).join(',')};
    INSERT INTO sr_user_bookmark(id, uuid, user_id, bookmark_id, starred_at, created_at) VALUES
      ${rows.map(id => `(${id}, 'uuid-${id}', ${ownerId}, ${id}, now() - interval '${added} days' - interval '${id} minutes', now() - interval '${added} days' - interval '${id} minutes')`).join(',')};
  `)
}

// The orchestrator's composition: the shared pool, then the viewer, then the page
async function page(service: ContentRecommendationService, viewerId: number, publishers: number[]) {
  const pool = await service.discoveryPool(publishers)
  const viewer = viewerId > 0 ? await service.discoveryViewer(viewerId) : null
  return service.discovery(pool, viewer)
}

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(`
    CREATE TABLE sr_user (id int PRIMARY KEY, deleted_at timestamptz, snapshot_sharing boolean DEFAULT true, picture text DEFAULT '');
    CREATE TABLE sr_bookmark (id int PRIMARY KEY, title text DEFAULT 'Article', target_url text, site_name text DEFAULT '', description text DEFAULT '', content_cover text DEFAULT '', private_user int DEFAULT 0, status text DEFAULT 'success', moderation_result int DEFAULT 0, published_at timestamptz DEFAULT now());
    CREATE TABLE sr_user_bookmark (id int PRIMARY KEY, uuid text, user_id int, bookmark_id int, title_translations jsonb, alias_title text DEFAULT '', is_starred boolean DEFAULT true, type int DEFAULT 0, deleted_at timestamptz, created_at timestamptz DEFAULT now(), starred_at timestamptz, UNIQUE(user_id, bookmark_id));
    CREATE TABLE sr_user_collection (id int PRIMARY KEY, owner_id int UNIQUE, collection_code text, translations jsonb, display_name text DEFAULT 'Collection', description text DEFAULT '', status int DEFAULT 1);
    CREATE TABLE sr_user_collection_stats (collection_id int UNIQUE, starred_count int DEFAULT 0, subscriber_count int DEFAULT 0, last_weekly_count int DEFAULT 0, last_weekly_at timestamptz);
    CREATE TABLE sr_bookmark_share (user_id int, bookmark_id int, is_enable boolean, UNIQUE(user_id, bookmark_id));
    CREATE TABLE sr_user_collection_subscriber (user_id int, collection_id int, is_deleted boolean DEFAULT false, is_active boolean DEFAULT true, is_cancelled boolean DEFAULT false, subscription_end_time timestamptz DEFAULT now() + interval '1 day');
  `)
  const prisma = { $queryRaw: async (query: Prisma.Sql) => (await pg.query(query.text, query.values)).rows } as unknown as HyperdrivePrismaClient
  db = new ContentRecommendationRepo(() => prisma)
})

afterAll(async () => {
  await pg.close()
})

beforeEach(async () => {
  await pg.exec(`
    TRUNCATE sr_user, sr_bookmark, sr_user_bookmark, sr_user_collection, sr_user_collection_stats, sr_bookmark_share, sr_user_collection_subscriber;
    INSERT INTO sr_user(id, picture) VALUES (1, ''), (2, 'https://img.example.com/tech.jpg'), (3, 'javascript:alert(1)'), (4, ''), (5, ''), (6, ''), (9, '');
    INSERT INTO sr_user_collection(id, owner_id, collection_code, display_name) VALUES
      (20, 2, 'Tech', 'Tech'), (30, 3, 'Health', 'Health'), (40, 4, 'Shops', 'Shops'),
      (50, 5, 'Thin', 'Thin'), (60, 6, 'Dormant', 'Dormant'), (90, 9, 'Reader', 'Reader');
    -- Triggers maintain these counts in production
    INSERT INTO sr_user_collection_stats(collection_id, starred_count, subscriber_count, last_weekly_count, last_weekly_at) VALUES
      (20, 8, 40, 8, now()), (30, 6, 3, 6, now()), (40, 5, 0, 5, now()), (50, 4, 0, 4, now()), (60, 9, 0, 0, now() - interval '91 days');
  `)
  await members(2, 200, 8)
  await members(3, 300, 6, { addedDaysAgo: 2 })
  await members(4, 400, 5, { addedDaysAgo: 3 })
  await members(5, 500, 4)
  await members(6, 600, 9, { addedDaysAgo: 91 })
  await members(9, 900, 20)
})

describe('Discover pool', () => {
  test('lists eligible publisher Collections only, with display-only previews', async () => {
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(result.signed_in).toBe(false)
    expect(result.personalized).toBe(false)
    expect(result.collections.map(collection => collection.code).sort()).toEqual(['Health', 'Shops', 'Tech'])
    const tech = result.collections.find(collection => collection.code === 'Tech')!
    expect(tech).toMatchObject({ avatar: 'https://img.example.com/tech.jpg', article_count: 8, week_count: 8, subscriber_count: 40, followed: false, recommended: false })
    expect(result.collections.find(collection => collection.code === 'Health')!.avatar).toBe('')
    expect(tech.previews.map(preview => preview.bookmark_uuid)).toEqual(['uuid-200', 'uuid-201'])
    expect(tech.previews[0]).toMatchObject({ title: 'Article 200', site_name: 'Example', url: 'https://example.com/200', cover: 'https://img.example.com/200.jpg', excerpt: 'Excerpt 200…' })
    expect(Date.parse(tech.previews[0].added_at)).toBeGreaterThan(Date.parse(tech.previews[1].added_at))

    // A republished member keeps its original star time, which the Collection page shows
    await pg.exec(`UPDATE sr_user_bookmark SET created_at = now() WHERE id = 300`)
    const republished = (await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)).collections.find(collection => collection.code === 'Health')!
    expect(republished.previews[0].bookmark_uuid).toBe('uuid-300')
    expect(Date.now() - Date.parse(republished.previews[0].added_at)).toBeGreaterThan(24 * 3600_000)
  })

  test('orders members by star time, so a republished member with an old star does not hide recent additions', async () => {
    // A republication recreates the member but keeps its original star time
    await pg.exec(`UPDATE sr_user_bookmark SET created_at = now(), starred_at = now() - interval '100 days' WHERE id = 400`)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(result.collections.map(collection => collection.code)).toContain('Shops')
  })

  test('skips hidden newest members instead of dropping the Collection', async () => {
    await pg.exec(`
      UPDATE sr_bookmark SET moderation_result = 1 WHERE id = 200;
      INSERT INTO sr_bookmark_share VALUES (2, 201, false);
      UPDATE sr_user_bookmark SET is_starred = false WHERE id = 202;
    `)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    const tech = result.collections.find(collection => collection.code === 'Tech')!
    // 202 is no longer a member; 200 and 201 are hidden, so the next two readable members stand in
    expect(tech.previews.map(preview => preview.bookmark_uuid)).toEqual(['uuid-203', 'uuid-204'])
    const hidden = ['uuid-200', 'uuid-201', 'uuid-202']
    expect(result.articles.some(article => hidden.includes(article.bookmark_uuid))).toBe(false)
  })

  test('reads a weekly count kept from an earlier week as 0', async () => {
    const lastWeek = new Date(discoveryWeekStart(Date.now()) - 3600_000).toISOString()
    await pg.exec(`UPDATE sr_user_collection_stats SET last_weekly_at = '${lastWeek}' WHERE collection_id = 20`)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(result.collections.find(collection => collection.code === 'Tech')).toMatchObject({ week_count: 0 })
    expect(result.collections.find(collection => collection.code === 'Health')).toMatchObject({ week_count: 6 })
  })

  test('cleans stored titles and minute-only WeChat excerpts', async () => {
    await pg.exec(`
      UPDATE sr_bookmark SET title = '涉税争议的&quot;新赛道&quot;', description = '2026-12-01 10:36', content_cover = 'data:image/png;base64,AAAA' WHERE id = 300;
    `)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    const preview = result.collections.find(collection => collection.code === 'Health')!.previews[0]
    expect(preview).toMatchObject({ title: '涉税争议的"新赛道"', excerpt: '', cover: '' })
  })

  test('shows no cover for a site icon, logo or badge, recognized by its file name', async () => {
    await pg.exec(`
      UPDATE sr_bookmark SET content_cover = 'https://static.gcores.com/assets/app-logo.66344e903b.png' WHERE id = 200;
      UPDATE sr_bookmark SET content_cover = 'https://lede-admin.nautil.us/uploads/nautilus-favicon-14.png?fm=png' WHERE id = 201;
      UPDATE sr_bookmark SET content_cover = 'https://github.com/a/b/actions/workflows/test.yml/badge.svg' WHERE id = 300;
      UPDATE sr_bookmark SET content_cover = 'https://www.bleepstatic.com/content/hl-images/2026/12/07/silicon-valley.jpg' WHERE id = 301;
      UPDATE sr_bookmark SET content_cover = 'https://mmbiz.qpic.cn/mmbiz_jpg/abc/0?wx_fmt=jpeg' WHERE id = 400;
    `)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    const covers = (code: string) => result.collections.find(collection => collection.code === code)!.previews.map(preview => preview.cover)
    expect(covers('Tech')).toEqual(['', ''])
    expect(covers('Health')).toEqual(['', 'https://www.bleepstatic.com/content/hl-images/2026/12/07/silicon-valley.jpg'])
    expect(covers('Shops')[0]).toBe('https://mmbiz.qpic.cn/mmbiz_jpg/abc/0?wx_fmt=jpeg')
  })

  test('judges freshness by the original WeChat minute, so an old article captured today does not look fresh', async () => {
    await pg.exec(`UPDATE sr_bookmark SET description = '2026-01-05 10:00' WHERE id BETWEEN 200 AND 207`)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(result.collections[0].code).toBe('Health')
  })

  test('drops a Collection whose stored count falls below five members', async () => {
    await pg.exec(`UPDATE sr_user_collection_stats SET starred_count = 4 WHERE collection_id = 40`)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(result.collections.map(collection => collection.code)).not.toContain('Shops')
  })

  test('returns an empty page without publisher accounts', async () => {
    const result = await page(new ContentRecommendationService(db, vectors()), 0, [])
    expect(result.collections).toEqual([])
    expect(result.articles).toEqual([])
  })

  test('parses the publisher account variable', () => {
    expect(publisherUserIds({ PUBLISHER_USER_IDS: ' 2, 3,x,0,-1,3 ' } as Env)).toEqual([2, 3])
    expect(publisherUserIds({} as Env)).toEqual([])
  })
})

describe('Discover article stream', () => {
  test('lists at most two articles per Collection with their Collection code', async () => {
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(result.articles.length).toBe(6)
    for (const code of ['Tech', 'Health', 'Shops']) expect(result.articles.filter(article => article.collection_code === code)).toHaveLength(2)
    expect(result.articles[0]).toMatchObject({ bookmark_uuid: 'uuid-200', title: 'Article 200', site_name: 'Example', excerpt: 'Excerpt 200…', url: 'https://example.com/200' })
    expect(result.articles.every(article => !article.reason)).toBe(true)
  })

  test("offers a Collection's newest members with a cover when its newest members have none", async () => {
    await pg.exec(`UPDATE sr_bookmark SET content_cover = '' WHERE id IN (200, 201); UPDATE sr_bookmark SET content_cover = 'https://img.example.com/app-logo.png' WHERE id = 202`)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    const tech = result.collections.find(collection => collection.code === 'Tech')!
    expect(tech.previews.map(preview => [preview.bookmark_uuid, preview.cover])).toEqual([
      ['uuid-200', ''],
      ['uuid-201', '']
    ])
    // The site logo counts as no cover
    const articles = result.articles.filter(article => article.collection_code === 'Tech')
    expect(articles.map(article => [article.bookmark_uuid, article.cover])).toEqual([
      ['uuid-203', 'https://img.example.com/203.jpg'],
      ['uuid-204', 'https://img.example.com/204.jpg']
    ])
  })

  test('excludes articles published more than 180 days ago or added more than 30 days ago', async () => {
    await pg.exec(`
      UPDATE sr_bookmark SET published_at = now() - interval '200 days' WHERE id IN (200, 201, 202, 203, 204, 205, 206, 207);
      UPDATE sr_user_bookmark SET starred_at = now() - interval '40 days', created_at = now() - interval '40 days' WHERE user_id = 3;
    `)
    const result = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(result.articles.map(article => article.collection_code)).toEqual(['Shops', 'Shops'])
  })
})

describe('Discover shared pool', () => {
  test('survives a JSON round trip, as through Redis, and yields the same pages', async () => {
    const readUser = vi.fn().mockImplementation(async (_id: number, kind: string) => (kind === 'article' ? [0, 1] : null))
    const service = new ContentRecommendationService(db, vectors({ readUser }))
    const pool = await service.discoveryPool(PUBLISHERS)
    expect(Object.keys(pool.vectors!).sort()).toEqual(['20', '30', '40'])
    const stored = JSON.parse(JSON.stringify(pool))
    expect(await service.discovery(stored, null)).toEqual(await service.discovery(pool, null))
    const viewer = await service.discoveryViewer(1)
    expect(await service.discovery(stored, viewer)).toEqual(await service.discovery(pool, viewer))
    expect((await service.discovery(stored, viewer)).personalized).toBe(true)
  })

  test('computes a signed-in page from a stored pool without reading the members again', async () => {
    const service = new ContentRecommendationService(db, vectors())
    const pool = JSON.parse(JSON.stringify(await service.discoveryPool(PUBLISHERS)))
    const getDiscovery = vi.spyOn(db, 'getDiscovery')
    await pg.exec(`INSERT INTO sr_user_collection_subscriber(user_id, collection_id) VALUES (1, 30)`)
    const result = await service.discovery(pool, await service.discoveryViewer(1))
    expect(getDiscovery).not.toHaveBeenCalled()
    expect(result.collections.at(-1)).toMatchObject({ code: 'Health', followed: true })
    expect(result.articles.some(article => article.collection_code === 'Health')).toBe(false)
    getDiscovery.mockRestore()
  })

  test('reads both preference vectors at once and prefers the saved-article one', async () => {
    const readUser = vi.fn().mockImplementation(async (_id: number, kind: string) => (kind === 'article' ? [0, 1] : [1, 0]))
    const service = new ContentRecommendationService(db, vectors({ readUser }))
    const viewer = await service.discoveryViewer(1)
    expect(readUser.mock.calls.map(call => call[1]).sort()).toEqual(['article', 'collection'])
    expect(viewer.preference.vector).toEqual([0, 1])
  })

  test('keeps the saved-article preference when the Collection preference read fails', async () => {
    const readUser = vi.fn().mockImplementation(async (_id: number, kind: string) => {
      if (kind === 'collection') throw new Error('down')
      return [0, 1]
    })
    const viewer = await new ContentRecommendationService(db, vectors({ readUser })).discoveryViewer(1)
    expect(viewer.preference).toEqual({ vector: [0, 1], failed: false })
  })

  test('falls back to the Collection preference when the saved-article read fails', async () => {
    const readUser = vi.fn().mockImplementation(async (_id: number, kind: string) => {
      if (kind === 'article') throw new Error('down')
      return [1, 0]
    })
    const viewer = await new ContentRecommendationService(db, vectors({ readUser })).discoveryViewer(1)
    expect(viewer.preference).toEqual({ vector: [1, 0], failed: false })
  })

  test('reports a failure, not a cold start, when a read fails and nothing usable remains', async () => {
    const readUser = vi.fn().mockImplementation(async (_id: number, kind: string) => {
      if (kind === 'article') throw new Error('down')
      return null
    })
    const viewer = await new ContentRecommendationService(db, vectors({ readUser })).discoveryViewer(1)
    expect(viewer.preference).toEqual({ vector: null, failed: true })
  })
})

describe('Discover for a signed-in reader', () => {
  test('marks subscriptions, moves them last and excludes their articles', async () => {
    await pg.exec(`INSERT INTO sr_user_collection_subscriber(user_id, collection_id) VALUES (1, 20)`)
    const result = await page(new ContentRecommendationService(db, vectors()), 1, PUBLISHERS)
    expect(result.reason).toBe('cold_start')
    expect(result.collections.at(-1)).toMatchObject({ code: 'Tech', followed: true, recommended: false })
    expect(result.articles.some(article => article.collection_code === 'Tech')).toBe(false)
  })

  test('treats a cancelled, deleted or expired subscription as not subscribed', async () => {
    await pg.exec(`
      INSERT INTO sr_user_collection_subscriber(user_id, collection_id, is_cancelled) VALUES (1, 20, true);
      INSERT INTO sr_user_collection_subscriber(user_id, collection_id, is_deleted) VALUES (1, 30, true);
      INSERT INTO sr_user_collection_subscriber(user_id, collection_id, subscription_end_time) VALUES (1, 40, now() - interval '1 day');
    `)
    const result = await page(new ContentRecommendationService(db, vectors()), 1, PUBLISHERS)
    expect(result.collections.every(collection => !collection.followed)).toBe(true)
  })

  test('ranks the Collection and articles that match saved articles first', async () => {
    const service = new ContentRecommendationService(
      db,
      vectors({ readUser: vi.fn().mockImplementation(async (_id: number, kind: string) => (kind === 'article' ? [0, 1] : null)) })
    )
    const anonymous = await page(new ContentRecommendationService(db, vectors()), 0, PUBLISHERS)
    expect(anonymous.collections[0].code).toBe('Tech')
    const result = await page(service, 1, PUBLISHERS)
    expect(result.personalized).toBe(true)
    expect(result.reason).toBeUndefined()
    expect(result.collections[0]).toMatchObject({ code: 'Health', recommended: true })
    expect(result.collections.filter(collection => collection.recommended)).toHaveLength(3)
    expect(result.articles.slice(0, 2).map(article => article.collection_code)).toEqual(['Health', 'Health'])
    expect(result.articles[0].reason).toBe('interest')
  })

  test('falls back to the Collection preference when no article preference exists', async () => {
    const readUser = vi.fn().mockImplementation(async (_id: number, kind: string) => (kind === 'collection' ? [0, 1] : null))
    const result = await page(new ContentRecommendationService(db, vectors({ readUser })), 1, PUBLISHERS)
    expect(readUser).toHaveBeenCalledWith(1, 'collection')
    expect(result.collections[0].code).toBe('Health')
  })

  test('does not label recommendations when the Collections have no vectors to compare', async () => {
    const service = new ContentRecommendationService(db, vectors({ readUser: vi.fn().mockResolvedValue([0, 1]), readCollections: vi.fn().mockResolvedValue(new Map()) }))
    const result = await page(service, 1, PUBLISHERS)
    expect(result.personalized).toBe(false)
    expect(result.collections.some(collection => collection.recommended)).toBe(false)
    expect(result.collections.map(collection => collection.code)).toEqual(['Tech', 'Health', 'Shops'])
  })

  test('serves the base order when vectors are unavailable', async () => {
    const service = new ContentRecommendationService(
      db,
      vectors({ readUser: vi.fn().mockRejectedValue(new Error('down')), readCollections: vi.fn().mockRejectedValue(new Error('down')) })
    )
    const result = await page(service, 1, PUBLISHERS)
    expect(result.personalized).toBe(false)
    expect(result.reason).toBeUndefined()
    expect(result.collections.map(collection => collection.code)).toEqual(['Tech', 'Health', 'Shops'])
    expect(result.articles).toHaveLength(6)
  })
})
