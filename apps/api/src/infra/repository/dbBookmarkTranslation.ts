import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import { PRISIMA_HYPERDRIVE_CLIENT } from '@/const/symbol'
import type { PrismaClient } from '@prisma/hyperdrive-client'
import type { BookmarkTranslationUnit } from '@slax-reader/contracts/bookmark-translation'

type TranslationKey = { user_bookmark_id: number; body_version: string; target_language: string; format_version: number }

@injectable()
export class BookmarkTranslationRepo {
  constructor(@inject(PRISIMA_HYPERDRIVE_CLIENT) private prismaPg: LazyInstance<PrismaClient>) {}

  async find(key: TranslationKey) {
    const row = await this.prismaPg().sr_user_bookmark_translation.findUnique({
      where: { user_bookmark_id_body_version_target_language_format_version: key },
      select: { payload: true }
    })
    return row?.payload as BookmarkTranslationUnit[] | undefined
  }

  async save(key: TranslationKey, model: string, payload: BookmarkTranslationUnit[]) {
    return this.prismaPg().$transaction(async tx => {
      const rows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM sr_user_bookmark
        WHERE id = ${key.user_bookmark_id} AND deleted_at IS NULL
        FOR UPDATE
      `
      if (!rows.length) return false
      await tx.sr_user_bookmark_translation.upsert({
        where: { user_bookmark_id_body_version_target_language_format_version: key },
        create: { ...key, model, payload },
        update: {}
      })
      return true
    })
  }
}
