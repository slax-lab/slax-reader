import { inject, injectable } from '../../decorators/di'
import { PRISIMA_HYPERDRIVE_CLIENT } from '../../const/symbol'
import type { LazyInstance } from '../../decorators/lazy'
import { Prisma, type PrismaClient as HyperdrivePrismaClient } from '@prisma/hyperdrive-client'
import type { TopicArticle } from '../../utils/morningTopic'
import { PUBLIC_MEMBER } from './dbContentRecommendation'

/** Newest members read per Collection, so its size does not change the cost of the read. */
const MEMBERS_PER_COLLECTION = 60

/** Read-only queries for the morning topic. */
@injectable()
export class MorningTopicRepo {
  constructor(@inject(PRISIMA_HYPERDRIVE_CLIENT) private prismaPg: LazyInstance<HyperdrivePrismaClient>) {}

  /** Readable publisher Collection members published from `since` to `until`, newest first. */
  async getCandidates(ownerIds: number[], since: Date, until: Date, limit: number): Promise<TopicArticle[]> {
    if (!ownerIds.length) return []
    const rows = await this.prismaPg().$queryRaw<(Omit<TopicArticle, 'publishedAt'> & { publishedAt: Date })[]>(Prisma.sql`
      SELECT ub.user_id AS "userId", b.id AS "bookmarkId", ub.uuid, COALESCE(NULLIF(ub.alias_title, ''), b.title) AS title,
        b.target_url AS url, b.site_name AS "siteName", b.byline, b.published_at AS "publishedAt", b.content_md_key AS "textKey"
      FROM sr_user_collection c
      JOIN sr_user owner ON owner.id = c.owner_id
      JOIN LATERAL (
        SELECT bookmark_id, uuid, alias_title, type, user_id, deleted_at, is_starred FROM sr_user_bookmark
        WHERE user_id = c.owner_id AND deleted_at IS NULL AND is_starred = true
        ORDER BY created_at DESC
        LIMIT ${MEMBERS_PER_COLLECTION}
      ) ub ON true
      JOIN sr_bookmark b ON b.id = ub.bookmark_id
      LEFT JOIN sr_bookmark_share share ON share.user_id = ub.user_id AND share.bookmark_id = b.id
      WHERE c.owner_id IN (${Prisma.join(ownerIds)}) AND ${PUBLIC_MEMBER}
        AND b.published_at >= ${since} AND b.published_at <= ${until}
      ORDER BY b.published_at DESC, ub.user_id, b.id LIMIT ${limit}
    `)
    return rows.map(row => ({ ...row, publishedAt: new Date(row.publishedAt).toISOString() }))
  }

  async getRecentSaves(userId: number, since: Date, limit: number): Promise<{ bookmarkId: number; title: string; url: string }[]> {
    return this.prismaPg().$queryRaw<{ bookmarkId: number; title: string; url: string }[]>(Prisma.sql`
      SELECT b.id AS "bookmarkId", COALESCE(NULLIF(ub.alias_title, ''), b.title) AS title, b.target_url AS url
      FROM sr_user_bookmark ub JOIN sr_bookmark b ON b.id = ub.bookmark_id
      WHERE ub.user_id = ${userId} AND ub.deleted_at IS NULL AND ub.type IN (0, 2) AND ub.created_at >= ${since}
      ORDER BY ub.created_at DESC, ub.id DESC LIMIT ${limit}
    `)
  }

  async getReader(userId: number): Promise<{ email: string; lang: string } | null> {
    const rows = await this.prismaPg().$queryRaw<{ email: string; lang: string }[]>(Prisma.sql`
      SELECT email, lang FROM sr_user WHERE id = ${userId} AND deleted_at IS NULL
    `)
    return rows[0] ?? null
  }
}
