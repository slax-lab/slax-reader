import { type MaybeRef, onScopeDispose, ref, shallowRef, toValue, watch } from 'vue'

import type { PowerSyncDatabase } from '@powersync/web'

export type LocalForkCopy = { status: string; updatedAt: string; receipt: string | null }

const COPY_SQL = `SELECT JSON_EXTRACT(metadata, '$.bookmark.status') AS status, updated_at, JSON_EXTRACT(metadata, '$.fork_receipt') AS receipt
  FROM sr_user_bookmark WHERE id = ? AND deleted_at IS NULL`

/** The reader's copy as PowerSync delivers it. `available` turns false when this document has no local database. */
export function useLocalForkCopy(copyUid: MaybeRef<string | null>) {
  const copy = shallowRef<LocalForkCopy | null>(null)
  const available = ref<boolean | null>(null)
  const nuxtApp = useNuxtApp()
  const database = import.meta.client
    ? Promise.resolve(nuxtApp.$powersyncWhenReady?.() as Promise<PowerSyncDatabase | null> | undefined).then(db => {
        available.value = !!db
        return db ?? null
      })
    : Promise.resolve(null)
  let stop: (() => void) | undefined

  watch(() => toValue(copyUid), async uid => {
    stop?.()
    stop = undefined
    copy.value = null
    const db = uid ? await database : null
    if (!db || toValue(copyUid) !== uid) return
    const controller = new AbortController()
    stop = () => controller.abort()
    db.watchWithCallback(COPY_SQL, [uid], {
      onResult: result => {
        const row = result.array[0] as { status: string | null; updated_at: string; receipt: string | null } | undefined
        copy.value = row ? { status: row.status ?? '', updatedAt: row.updated_at, receipt: row.receipt } : null
      }
    }, { signal: controller.signal, tables: ['sr_user_bookmark'], throttleMs: 300 })
  }, { immediate: true })

  onScopeDispose(() => stop?.())
  return { copy, available }
}
