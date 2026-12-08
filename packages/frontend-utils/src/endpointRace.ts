// Chooses one of several equivalent PowerSync endpoints by racing an unauthenticated liveness request to each.
// Probes carry no token and no sync request, so a losing endpoint never opens a sync session.

export type EndpointProbeResult = 'win' | 'cancelled' | 'failure' | 'timeout'

export interface EndpointProbe {
  endpoint: string
  position: number
  result: EndpointProbeResult
  /** Elapsed milliseconds from the race start to the response or failure; absent for `cancelled` and `timeout`. */
  durationMs?: number
  status?: number
}

export interface EndpointRace {
  id: string
  winner?: string
  probes: EndpointProbe[]
  /** The caller abandoned the race; its probes are not observations. */
  aborted?: boolean
}

export interface ProbeResponse {
  ok: boolean
  status: number
  text(): Promise<unknown>
}

export type ProbeFetch = (url: string, init: { method: 'GET'; cache: 'no-store'; credentials: 'omit'; signal: AbortSignal }) => Promise<ProbeResponse>

export const ENDPOINT_RACE_TIMEOUT_MS = 10_000

/** Origins (no path, query or fragment) sharing `endpoint`'s scheme, in order and without duplicates; `[endpoint]` when none remain. */
export function endpointCandidates(endpoint: string, endpoints?: unknown): string[] {
  let protocol: string | undefined
  try {
    protocol = new URL(endpoint).protocol
  } catch {
    return [endpoint]
  }
  const candidates: string[] = []
  if (Array.isArray(endpoints)) {
    for (const value of endpoints) {
      if (typeof value !== 'string' || candidates.includes(value)) continue
      try {
        const url = new URL(value)
        if (url.protocol === protocol && url.origin === value) candidates.push(value)
      } catch {
        // Not an absolute URL.
      }
    }
  }
  return candidates.length ? candidates : [endpoint]
}

/**
 * Sends `GET <candidate>/probes/liveness` to every candidate at once. The first 2xx wins and the other requests are
 * aborted; non-2xx answers and network failures drop out. With fewer than two candidates no request is sent.
 */
export function raceEndpoints(options: { candidates: string[]; fetch: ProbeFetch; timeoutMs?: number; signal?: AbortSignal; now?: () => number }): Promise<EndpointRace> {
  const { candidates, timeoutMs = ENDPOINT_RACE_TIMEOUT_MS, signal, now = Date.now } = options
  const probe = options.fetch
  const id = `${now().toString(16)}${Math.random().toString(16).slice(2, 10)}`
  if (candidates.length < 2) return Promise.resolve({ id, winner: candidates[0], probes: [] })
  return new Promise(resolve => {
    const startedAt = now()
    const probes: (EndpointProbe | undefined)[] = candidates.map(() => undefined)
    const controllers = candidates.map(() => new AbortController())
    let remaining = candidates.length
    let settled = false
    const finish = (winner?: string, aborted = false) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      const pending: EndpointProbeResult = winner || aborted ? 'cancelled' : 'timeout'
      candidates.forEach((endpoint, position) => {
        if (probes[position]) return
        probes[position] = { endpoint, position, result: pending }
        controllers[position]!.abort()
      })
      resolve({ id, ...(winner ? { winner } : {}), probes: probes as EndpointProbe[], ...(aborted ? { aborted } : {}) })
    }
    const onAbort = () => finish(undefined, true)
    const timer = setTimeout(() => finish(), timeoutMs)
    if (signal?.aborted) return onAbort()
    signal?.addEventListener('abort', onAbort, { once: true })
    const dropOut = (position: number, failure: EndpointProbe) => {
      probes[position] = failure
      if (--remaining === 0) finish()
    }
    candidates.forEach((endpoint, position) => {
      probe(`${endpoint}/probes/liveness`, { method: 'GET', cache: 'no-store', credentials: 'omit', signal: controllers[position]!.signal }).then(
        response => {
          // Reading the small body returns an HTTP/1.1 connection to the pool for the stream to reuse.
          void response.text().catch(() => undefined)
          if (settled) return
          const durationMs = Math.max(0, now() - startedAt)
          if (!response.ok) return dropOut(position, { endpoint, position, result: 'failure', durationMs, status: response.status })
          probes[position] = { endpoint, position, result: 'win', durationMs }
          finish(endpoint)
        },
        () => {
          if (!settled) dropOut(position, { endpoint, position, result: 'failure', durationMs: Math.max(0, now() - startedAt) })
        }
      )
    })
  })
}

const hostOf = (endpoint: string) => {
  try {
    return new URL(endpoint).hostname
  } catch {
    return ''
  }
}

/** One `powersync_endpoint_probe` telemetry row per candidate; the endpoint itself is reduced to its host. */
export function endpointProbeRows(race: EndpointRace): { label: EndpointProbeResult; properties: Record<string, string | number> }[] {
  return race.probes.map(probe => ({
    label: probe.result,
    properties: {
      race_id: race.id,
      endpoint_host: hostOf(probe.endpoint),
      candidate_count: race.probes.length,
      position: probe.position,
      result: probe.result,
      ...(probe.durationMs !== undefined ? { duration_ms: probe.durationMs } : {}),
      ...(probe.status !== undefined ? { status: probe.status } : {})
    }
  }))
}
