import { endpointCandidates, endpointProbeRows, type ProbeFetch, raceEndpoints } from '@commons/frontend-utils/endpointRace'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const A = 'https://a.sync.test'
const B = 'https://b.sync.test'

type Reply = { at: number; status?: number; fail?: boolean }
// A fake fetch whose replies arrive at fixed fake-clock times and that honours abort.
function scripted(replies: Record<string, Reply | undefined>) {
  const calls: { url: string; init: Parameters<ProbeFetch>[1] }[] = []
  const aborted: string[] = []
  const fetch: ProbeFetch = (url, init) => {
    calls.push({ url, init })
    return new Promise((resolve, reject) => {
      const reply = replies[url.replace('/probes/liveness', '')]
      init.signal.addEventListener('abort', () => {
        aborted.push(url)
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
      })
      if (!reply) return
      setTimeout(() => {
        if (init.signal.aborted) return
        if (reply.fail) reject(new TypeError('network'))
        else resolve({ ok: (reply.status ?? 200) < 300, status: reply.status ?? 200, text: async () => '' })
      }, reply.at)
    })
  }
  return { fetch, calls, aborted }
}

beforeEach(() => {
  vi.useFakeTimers({ now: 0 })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('endpoint candidates', () => {
  it('keeps origins with the endpoint scheme, in order and without duplicates', () => {
    expect(endpointCandidates(A, [B, 'http://c.sync.test', 'not a url', B, 7, A])).toEqual([B, A])
  })
  it('keeps only origins, so an entry with a path, query or trailing slash is dropped', () => {
    expect(endpointCandidates(A, [`${B}/sync`, `${B}?x=1`, `${B}/`, B])).toEqual([B])
  })
  it('falls back to the endpoint when the list is absent or nothing valid remains', () => {
    expect(endpointCandidates(A)).toEqual([A])
    expect(endpointCandidates(A, ['ftp://x'])).toEqual([A])
    expect(endpointCandidates(A, 'not a list')).toEqual([A])
  })
})

describe('endpoint race', () => {
  it('selects the first 2xx answer and aborts the other request', async () => {
    const probe = scripted({ [A]: { at: 300 }, [B]: { at: 120 } })
    const pending = raceEndpoints({ candidates: [A, B], fetch: probe.fetch })
    await vi.advanceTimersByTimeAsync(120)
    const race = await pending
    expect(race.winner).toBe(B)
    expect(race.probes).toEqual([
      { endpoint: A, position: 0, result: 'cancelled' },
      { endpoint: B, position: 1, result: 'win', durationMs: 120 }
    ])
    expect(probe.aborted).toEqual([`${A}/probes/liveness`])
    expect(probe.calls.map(call => call.init)).toEqual([0, 1].map(() => expect.objectContaining({ method: 'GET', cache: 'no-store', credentials: 'omit' })))
    expect(probe.calls.every(call => !('headers' in call.init))).toBe(true)
  })

  it('drops a failing endpoint and keeps waiting for the other', async () => {
    const probe = scripted({ [A]: { at: 40, status: 502 }, [B]: { at: 200 } })
    const pending = raceEndpoints({ candidates: [A, B], fetch: probe.fetch })
    await vi.advanceTimersByTimeAsync(200)
    const race = await pending
    expect(race.winner).toBe(B)
    expect(race.probes[0]).toEqual({ endpoint: A, position: 0, result: 'failure', durationMs: 40, status: 502 })
  })

  it('reports no winner when every endpoint fails', async () => {
    const probe = scripted({ [A]: { at: 10, fail: true }, [B]: { at: 20, status: 503 } })
    const pending = raceEndpoints({ candidates: [A, B], fetch: probe.fetch })
    await vi.advanceTimersByTimeAsync(20)
    const race = await pending
    expect(race.winner).toBeUndefined()
    expect(race.probes.map(p => [p.result, p.durationMs, p.status])).toEqual([
      ['failure', 10, undefined],
      ['failure', 20, 503]
    ])
  })

  it('times out pending requests at the deadline and aborts them', async () => {
    const probe = scripted({ [A]: { at: 80, status: 503 }, [B]: undefined })
    const pending = raceEndpoints({ candidates: [A, B], fetch: probe.fetch, timeoutMs: 10_000 })
    await vi.advanceTimersByTimeAsync(9_999)
    let settled = false
    void pending.then(() => (settled = true))
    await Promise.resolve()
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    const race = await pending
    expect(race.winner).toBeUndefined()
    expect(race.probes.map(p => p.result)).toEqual(['failure', 'timeout'])
    expect(race.probes[1]).not.toHaveProperty('durationMs')
    expect(probe.aborted).toEqual([`${B}/probes/liveness`])
  })

  it('aborts every probe and selects nothing when the caller abandons the race', async () => {
    const probe = scripted({ [A]: { at: 500 }, [B]: { at: 500 } })
    const controller = new AbortController()
    const pending = raceEndpoints({ candidates: [A, B], fetch: probe.fetch, signal: controller.signal })
    await vi.advanceTimersByTimeAsync(100)
    controller.abort()
    const race = await pending
    expect(race.aborted).toBe(true)
    expect(race.winner).toBeUndefined()
    expect(race.probes.map(p => p.result)).toEqual(['cancelled', 'cancelled'])
    expect(probe.aborted).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1000)
    expect((await pending).winner).toBeUndefined()
  })

  it('sends no request for a single candidate', async () => {
    const probe = scripted({})
    await expect(raceEndpoints({ candidates: [A], fetch: probe.fetch })).resolves.toMatchObject({ winner: A, probes: [] })
    expect(probe.calls).toHaveLength(0)
  })

  it('turns each probe into a telemetry row with the host only', async () => {
    const probe = scripted({ [A]: { at: 300 }, [B]: { at: 120 } })
    const pending = raceEndpoints({ candidates: [A, B], fetch: probe.fetch })
    await vi.advanceTimersByTimeAsync(120)
    const race = await pending
    expect(endpointProbeRows(race)).toEqual([
      { label: 'cancelled', properties: { race_id: race.id, endpoint_host: 'a.sync.test', candidate_count: 2, position: 0, result: 'cancelled' } },
      { label: 'win', properties: { race_id: race.id, endpoint_host: 'b.sync.test', candidate_count: 2, position: 1, result: 'win', duration_ms: 120 } }
    ])
  })
})
