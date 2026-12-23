import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import { PRISIMA_HYPERDRIVE_CLIENT } from '@/const/symbol'
import type { Prisma, PrismaClient } from '@prisma/hyperdrive-client'

type TranslationKey = { user_bookmark_id: number; body_version: string; target_language: string; format_version: number }

@injectable()
export class BookmarkTranslationRepo {
  constructor(@inject(PRISIMA_HYPERDRIVE_CLIENT) private prismaPg: LazyInstance<PrismaClient>) {}

  async findParagraphs(key: TranslationKey, fingerprints: string[]) {
    const row = await this.prismaPg().sr_user_bookmark_translation.findUnique({
      where: { user_bookmark_id_body_version_target_language_format_version: key },
      select: { payload: true }
    })
    const units = this.paragraphUnits(row?.payload)
    return new Map(
      fingerprints.flatMap(fingerprint => {
        const text = units[fingerprint]
        return typeof text === 'string' ? [[fingerprint, text] as const] : []
      })
    )
  }

  async mergeParagraphs(key: TranslationKey, model: string, generated: ReadonlyMap<string, string>) {
    const canonical = new Map(generated)
    let written = 0
    let skippedAtLimit = 0
    const live = await this.withLiveBookmark(key, async tx => {
      const where = { user_bookmark_id_body_version_target_language_format_version: key }
      const row = await tx.sr_user_bookmark_translation.findUnique({ where, select: { payload: true } })
      const units = this.paragraphUnits(row?.payload)
      let length = JSON.stringify(units).length
      for (const [fingerprint, text] of generated) {
        const previous = units[fingerprint]
        if (typeof previous === 'string') {
          canonical.set(fingerprint, previous)
          continue
        }
        const entryLength = fingerprint.length + JSON.stringify(text).length + 4
        if (length + entryLength > 1_000_000) {
          skippedAtLimit++
          continue
        }
        units[fingerprint] = text
        length += entryLength
        written++
      }
      if (!written) return
      const payload = { units }
      await tx.sr_user_bookmark_translation.upsert({ where, create: { ...key, model, payload }, update: { payload } })
    })
    return live ? { canonical, written, skippedAtLimit } : null
  }

  private paragraphUnits(payload: Prisma.JsonValue | undefined) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {}
    const { units } = payload
    if (!units || typeof units !== 'object' || Array.isArray(units)) return {}
    return { ...units }
  }

  private async withLiveBookmark(key: TranslationKey, write: (tx: Prisma.TransactionClient) => Promise<void>) {
    return this.prismaPg().$transaction(async tx => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '750ms'`
      const rows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM sr_user_bookmark
        WHERE id = ${key.user_bookmark_id} AND deleted_at IS NULL
        FOR UPDATE
      `
      if (!rows.length) return false
      await write(tx)
      return true
    })
  }
}
