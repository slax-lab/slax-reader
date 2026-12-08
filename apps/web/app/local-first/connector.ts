// PowerSync 后端连接器 —— 移植 slax-reader-client 的 PowerSync.kt（Connector）。
// fetchCredentials → POST /v1/sync/token, then races the candidate endpoints to choose this connection's endpoint;
// uploadData → getCrudBatch → diffChanges → POST /v1/sync/changes。
// 与后端 SyncChangeItem 1:1（table/id/op/data/preData）。后端把 data 当 Record<string,string>，
// metadata 的嵌套变更要拆成点路径（metadata.tags / metadata.share.is_enable）才命中后端解析分支。
import { endpointCandidates, type EndpointRace, type ProbeFetch, raceEndpoints } from '@commons/frontend-utils/endpointRace'
import { type AbstractPowerSyncDatabase, type CrudEntry, type PowerSyncBackendConnector, type PowerSyncCredentials, UpdateType } from '@powersync/web'

interface ShareSettings {
  is_enable?: boolean
  show_line?: boolean
  allow_line?: boolean
  show_comment?: boolean
  allow_comment?: boolean
  show_userinfo?: boolean
  share_code?: string
  created_at?: string
}
interface BookmarkMetadata {
  tags?: string[]
  share?: ShareSettings | null
}

type ChangeMap = Record<string, string | null>

// 对照 client diffChanges：普通字段直 diff；metadata 字段拆成 metadata.tags / metadata.share.<field> 点路径
function diffChanges(data?: Record<string, unknown>, preData?: Record<string, unknown>): { changes: ChangeMap | null; preChanges: ChangeMap | null } {
  if (!data) return { changes: null, preChanges: null }
  const toStr = (v: unknown): string | null => (v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v))

  if (!preData) {
    const all: ChangeMap = {}
    for (const [k, v] of Object.entries(data)) all[k] = toStr(v)
    return { changes: all, preChanges: null }
  }

  const changes: ChangeMap = {}
  const preChanges: ChangeMap = {}
  for (const [key, value] of Object.entries(data)) {
    const old = preData[key]
    if (toStr(value) === toStr(old)) continue

    if (key === 'metadata') {
      try {
        const nm = JSON.parse((value as string) || '{}') as BookmarkMetadata
        const om = JSON.parse((old as string) || '{}') as BookmarkMetadata
        if (JSON.stringify(nm.tags ?? null) !== JSON.stringify(om.tags ?? null)) {
          changes['metadata.tags'] = JSON.stringify(nm.tags ?? [])
          preChanges['metadata.tags'] = JSON.stringify(om.tags ?? [])
        }
        const ns = nm.share
        const os = om.share
        // 后端只认 metadata.share.is_enable（值为含 is_enable 的 JSON）
        if ((ns?.is_enable ?? null) !== (os?.is_enable ?? null)) {
          changes['metadata.share.is_enable'] = JSON.stringify({ is_enable: ns?.is_enable })
          preChanges['metadata.share.is_enable'] = JSON.stringify({ is_enable: os?.is_enable })
        }
      } catch {
        changes['metadata'] = toStr(value)
        preChanges['metadata'] = toStr(old)
      }
    } else {
      changes[key] = toStr(value)
      preChanges[key] = toStr(old)
    }
  }
  return {
    changes: Object.keys(changes).length ? changes : null,
    preChanges: Object.keys(preChanges).length ? preChanges : null
  }
}

interface SyncChangeItem {
  table: string
  id: string
  op: string
  data?: ChangeMap | null
  preData?: ChangeMap | null
}

export interface SyncCredentialsResponse {
  token: string
  endpoint: string
  endpoints?: string[]
}

export interface CreateConnectorOptions {
  // Calls /v1/sync/token and returns the backend's { token, endpoint, endpoints }.
  fetchToken: () => Promise<SyncCredentialsResponse>
  // POST /v1/sync/changes
  uploadChanges: (changes: SyncChangeItem[]) => Promise<void>
  onError?: (e: unknown) => void
  // One call per credential acquisition: `cache` for stored credentials, `api` for a fetched token
  // (callers that share an in-flight fetch are reported once).
  onCredentials?: (source: 'cache' | 'api', durationMs: number) => void
  // Called once per failed token request, in the calling tab where the response and its Ray ID are known.
  onCredentialsFailed?: (error: unknown) => void
  // Called after a submitted batch has been completed locally.
  onAcknowledged?: (batchSize: number, durationMs: number) => void
  // Probes the candidate endpoints; defaults to the global fetch, which shares the sync worker's connection pool.
  probe?: ProbeFetch
  // One call per race over two or more candidates, in the tab that ran it.
  onEndpointRace?: (race: EndpointRace) => void
  // Called once per race without a winner, before the connection attempt fails as `connect`.
  onEndpointRaceFailed?: (error: unknown) => void
  // The endpoint handed to the SDK for this attempt.
  onEndpointSelected?: (endpoint: string) => void
}

export async function fetchSyncCredentials(options: {
  baseUrl: string
  authToken?: string | null
  onUnauthorized: () => Promise<void> | void
}): Promise<SyncCredentialsResponse> {
  if (!options.authToken) return { token: '', endpoint: '' }
  const expMs = getJwtExpMs(options.authToken)
  if (expMs !== null && Date.now() >= expMs) {
    await options.onUnauthorized()
    return { token: '', endpoint: '' }
  }

  const response = await fetch(`${options.baseUrl.replace(/\/$/, '')}/v1/sync/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.authToken}` }
  })
  if (response.status === 401) {
    await options.onUnauthorized()
    return { token: '', endpoint: '' }
  }
  if (!response.ok) throw Object.assign(new Error(`[powersync] sync token failed: ${response.status}`), { phase: 'token', ray: response.headers.get('cf-ray') ?? undefined })

  const result = (await response.json()) as { data?: { token?: string; endpoint?: string; endpoints?: unknown } }
  const endpoint = result.data?.endpoint ?? ''
  return { token: result.data?.token ?? '', endpoint, ...(endpoint ? { endpoints: endpointCandidates(endpoint, result.data?.endpoints) } : {}) }
}

type RefreshablePowerSyncBackendConnector = PowerSyncBackendConnector & {
  invalidateCredentials: () => void
  // Starts a race from the cached candidate list, so it runs while the local database initializes.
  prewarm: () => void
}

const CREDS_STORAGE_KEY = 'slax:powersync:creds'
const REFRESH_MARGIN = 5 * 60 * 1000 // 提前 5 分钟刷新
const PREWARM_MAX_AGE_MS = 30_000

function jwtPayload(token: string): { exp?: unknown; sub?: unknown } | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as { exp?: unknown; sub?: unknown }
  } catch {
    return null
  }
}

function getJwtExpMs(token: string): number | null {
  const exp = jwtPayload(token)?.exp
  return typeof exp === 'number' ? exp * 1000 : null
}

// The account a sync token belongs to; a race serves and reports only for that account.
const tokenOwner = (token: string) => {
  const sub = jwtPayload(token)?.sub
  return typeof sub === 'string' ? sub : ''
}

interface StoredCreds {
  token: string
  endpoint: string
  // Absent in entries written before the endpoint list existed; treated as `[endpoint]`.
  endpoints?: string[]
  expMs: number
}

function loadStoredCreds(): StoredCreds | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(CREDS_STORAGE_KEY)
    if (!raw) return null
    const o = JSON.parse(raw) as Partial<StoredCreds>
    if (!o.token || !o.endpoint || !o.expMs) return null
    return { token: o.token, endpoint: o.endpoint, endpoints: endpointCandidates(o.endpoint, o.endpoints), expMs: o.expMs }
  } catch {
    return null
  }
}

function saveStoredCreds(c: StoredCreds) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(CREDS_STORAGE_KEY, JSON.stringify(c))
  } catch {
    /* ignore */
  }
}

// 登出/换号时清除持久化的 sync token
export function clearSyncCredsCache() {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(CREDS_STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

// Observers are diagnostics; a throwing observer must not change credential or upload results.
const notify = (observe: () => void) => {
  try {
    observe()
  } catch {
    // Ignored.
  }
}

const endpointRaceFailure = (race: EndpointRace) =>
  Object.assign(new Error(`[powersync] no sync endpoint answered (${race.probes.map(probe => probe.result).join(', ')})`), { name: 'PowerSyncEndpointRaceError', phase: 'connect', stage: 'endpoint_race' })

export function createConnector(opts: CreateConnectorOptions): RefreshablePowerSyncBackendConnector {
  let inflight: Promise<PowerSyncCredentials | null> | null = null
  // A race started from the cached list before the SDK asked; it serves exactly one connection attempt. With several
  // tabs the shared sync worker asks only one of them, so another tab's race is used only while it is recent.
  let prewarmed: { key: string; owner: string; startedAt: number; race: Promise<EndpointRace> } | null = null
  const probe: ProbeFetch = opts.probe ?? ((url, init) => fetch(url, init))
  // A race finishing after sign-out or an account switch is not reported under the next account.
  const startRace = (candidates: string[], owner: string) => {
    const race = raceEndpoints({ candidates, fetch: probe })
    void race.then(result => {
      const current = loadStoredCreds()
      if (current && tokenOwner(current.token) === owner) notify(() => opts.onEndpointRace?.(result))
    })
    return race
  }
  // The selected endpoint for one attempt; a race without a winner fails the attempt as `connect`.
  const select = async (credentials: { endpoint: string; token: string; endpoints?: string[] }, pending?: Promise<EndpointRace>) => {
    const candidates = endpointCandidates(credentials.endpoint, credentials.endpoints)
    if (candidates.length < 2) {
      notify(() => opts.onEndpointSelected?.(credentials.endpoint))
      return credentials.endpoint
    }
    const race = await (pending ?? startRace(candidates, tokenOwner(credentials.token)))
    if (race.winner) {
      const winner = race.winner
      notify(() => opts.onEndpointSelected?.(winner))
      return winner
    }
    const error = endpointRaceFailure(race)
    notify(() => opts.onEndpointRaceFailed?.(error))
    throw error
  }
  const takePrewarmed = (candidates: string[], owner: string) => {
    const taken = prewarmed
    prewarmed = null
    return taken && taken.key === candidates.join(',') && taken.owner === owner && Date.now() - taken.startedAt < PREWARM_MAX_AGE_MS ? taken.race : undefined
  }

  return {
    prewarm() {
      const cached = loadStoredCreds()
      const candidates = cached ? endpointCandidates(cached.endpoint, cached.endpoints) : []
      if (!cached || candidates.length < 2 || (prewarmed && Date.now() - prewarmed.startedAt < PREWARM_MAX_AGE_MS)) return
      const owner = tokenOwner(cached.token)
      prewarmed = { key: candidates.join(','), owner, startedAt: Date.now(), race: startRace(candidates, owner) }
    },

    async fetchCredentials(): Promise<PowerSyncCredentials | null> {
      // PowerSync calls this several times concurrently while connecting; the calls share one /v1/sync/token request and one race.
      if (inflight) return inflight
      inflight = (async () => {
        try {
          // The token is valid for 24 h: it is kept in localStorage, reused across reloads and fetched again only near expiry.
          const cached = loadStoredCreds()
          const cachedCandidates = cached ? endpointCandidates(cached.endpoint, cached.endpoints) : []
          const cachedOwner = cached ? tokenOwner(cached.token) : ''
          const pending = cachedCandidates.length > 1 ? (takePrewarmed(cachedCandidates, cachedOwner) ?? startRace(cachedCandidates, cachedOwner)) : undefined
          if (cached && Date.now() < cached.expMs - REFRESH_MARGIN) {
            notify(() => opts.onCredentials?.('cache', 0))
            return { endpoint: await select(cached, pending), token: cached.token }
          }
          const startedAt = Date.now()
          let fetched: Awaited<ReturnType<typeof opts.fetchToken>>
          try {
            fetched = await opts.fetchToken()
          } catch (error) {
            if (typeof error === 'object' && error !== null && !('phase' in error)) Object.assign(error, { phase: 'token' })
            notify(() => opts.onCredentialsFailed?.(error))
            throw error
          }
          const { token, endpoint } = fetched
          if (!token || !endpoint) return null
          const endpoints = endpointCandidates(endpoint, fetched.endpoints)
          const expMs = getJwtExpMs(token) ?? Date.now() + 24 * 60 * 60 * 1000
          saveStoredCreds({ token, endpoint, endpoints, expMs })
          notify(() => opts.onCredentials?.('api', Math.max(0, Date.now() - startedAt)))
          // The race started from the cached list keeps running during the token request; a changed list or another
          // account races anew.
          const reuse = pending && cachedCandidates.join(',') === endpoints.join(',') && cachedOwner === tokenOwner(token) ? pending : undefined
          return { endpoint: await select({ endpoint, token, endpoints }, reuse), token }
        } finally {
          inflight = null
        }
      })()
      return inflight
    },

    invalidateCredentials() {
      clearSyncCredsCache()
    },

    async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
      const batch = await database.getCrudBatch()
      if (!batch) return

      try {
        const changes: SyncChangeItem[] = batch.crud.map((entry: CrudEntry) => {
          // DELETE 没有 opData；PUT/PATCH 有
          const { changes: data, preChanges: preData } = entry.op === UpdateType.DELETE ? { changes: null, preChanges: null } : diffChanges(entry.opData, entry.previousValues)
          return { table: entry.table, id: entry.id, op: entry.op.toString(), data, preData }
        })
        await opts.uploadChanges(changes)
        const acknowledgeStartedAt = Date.now()
        // The server accepted the batch; a failure here is the local acknowledgement, not the submission.
        try {
          await batch.complete()
        } catch (error) {
          if (typeof error === 'object' && error !== null) Object.assign(error, { step: 'acknowledge' })
          throw error
        }
        notify(() => opts.onAcknowledged?.(changes.length, Math.max(0, Date.now() - acknowledgeStartedAt)))
      } catch (e) {
        opts.onError?.(e)
        throw e // 抛出 → PowerSync 自动重试
      }
    }
  }
}
