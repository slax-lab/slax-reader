import { createConnector, fetchSyncCredentials } from '~~/app/local-first/connector'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const CREDS_STORAGE_KEY = 'slax:powersync:creds'
const jwtWithExp = (exp: number) => `header.${btoa(JSON.stringify({ exp }))}.signature`

afterEach(() => {
  vi.restoreAllMocks()
})

beforeEach(() => {
  localStorage.clear()
})

describe('PowerSync connector credentials', () => {
  it('drops rejected cached credentials and fetches a fresh token', async () => {
    localStorage.setItem(
      CREDS_STORAGE_KEY,
      JSON.stringify({ token: 'stale-token', endpoint: 'https://old.powersync.test', expMs: Date.now() + 60 * 60_000 })
    )
    const fetchToken = vi.fn(async () => ({ token: 'fresh-token', endpoint: 'https://new.powersync.test' }))
    const connector = createConnector({ fetchToken, uploadChanges: vi.fn() })

    await expect(connector.fetchCredentials()).resolves.toEqual({
      token: 'stale-token',
      endpoint: 'https://old.powersync.test'
    })
    expect(fetchToken).not.toHaveBeenCalled()

    connector.invalidateCredentials()

    await expect(connector.fetchCredentials()).resolves.toEqual({
      token: 'fresh-token',
      endpoint: 'https://new.powersync.test'
    })
    expect(fetchToken).toHaveBeenCalledOnce()
  })

  it('observes credentials invalidated by another tab', async () => {
    localStorage.setItem(
      CREDS_STORAGE_KEY,
      JSON.stringify({ token: 'shared-token', endpoint: 'https://powersync.test', expMs: Date.now() + 60 * 60_000 })
    )
    const fetchToken = vi.fn(async () => ({ token: 'replacement-token', endpoint: 'https://powersync.test' }))
    const connector = createConnector({ fetchToken, uploadChanges: vi.fn() })

    await connector.fetchCredentials()
    localStorage.removeItem(CREDS_STORAGE_KEY)
    await expect(connector.fetchCredentials()).resolves.toEqual({
      token: 'replacement-token',
      endpoint: 'https://powersync.test'
    })
    expect(fetchToken).toHaveBeenCalledOnce()
  })
})

describe('PowerSync login credentials', () => {
  it('makes no request when the login token is empty', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')

    await expect(fetchSyncCredentials({ baseUrl: 'https://api.test', authToken: '', onUnauthorized: vi.fn() })).resolves.toEqual({ token: '', endpoint: '' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops requesting after a 401 clears a rejected token', async () => {
    let authToken: string | undefined = jwtWithExp(Math.floor(Date.now() / 1000) + 60)
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }))
    const getCredentials = () =>
      fetchSyncCredentials({
        baseUrl: 'https://api.test',
        authToken,
        onUnauthorized: () => {
          authToken = undefined
        }
      })

    await expect(getCredentials()).resolves.toEqual({ token: '', endpoint: '' })
    await expect(getCredentials()).resolves.toEqual({ token: '', endpoint: '' })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('never requests with an expired JWT, including after an extension bridge remount', async () => {
    const expiredToken = jwtWithExp(Math.floor(Date.now() / 1000) - 60)
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const onUnauthorized = vi.fn()

    await fetchSyncCredentials({ baseUrl: 'https://api.test', authToken: expiredToken, onUnauthorized })
    // The extension can inject the same stale token again after recreating its iframe.
    await fetchSyncCredentials({ baseUrl: 'https://api.test', authToken: expiredToken, onUnauthorized })

    expect(fetchMock).not.toHaveBeenCalled()
    expect(onUnauthorized).toHaveBeenCalledTimes(2)
  })

  it('still requests normally with a valid JWT', async () => {
    const validToken = jwtWithExp(Math.floor(Date.now() / 1000) + 60)
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: { token: 'sync-token', endpoint: 'https://powersync.test' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    )
    const onUnauthorized = vi.fn()

    await expect(fetchSyncCredentials({ baseUrl: 'https://api.test/', authToken: validToken, onUnauthorized })).resolves.toEqual({
      token: 'sync-token',
      endpoint: 'https://powersync.test',
      endpoints: ['https://powersync.test']
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('reports where credentials came from, once per shared fetch', async () => {
    const onCredentials = vi.fn()
    let release!: () => void
    const gate = new Promise<void>(resolve => {
      release = resolve
    })
    const fetchToken = vi.fn(async () => {
      await gate
      return { token: jwtWithExp(Math.floor(Date.now() / 1000) + 3600), endpoint: 'https://powersync.test' }
    })
    const connector = createConnector({ fetchToken, uploadChanges: vi.fn(), onCredentials })
    const shared = Promise.all([connector.fetchCredentials(), connector.fetchCredentials()])
    release()
    await shared
    await connector.fetchCredentials()
    expect(onCredentials.mock.calls.map(([source]) => source)).toEqual(['api', 'cache'])
    expect(typeof onCredentials.mock.calls[0]![1]).toBe('number')
  })

  it('reports the acknowledgement after a submitted batch completes', async () => {
    const order: string[] = []
    const connector = createConnector({
      fetchToken: vi.fn(),
      uploadChanges: vi.fn(async () => {
        order.push('submit')
      }),
      onAcknowledged: (size: number) => order.push(`ack:${size}`)
    })
    const batch = {
      crud: [{ table: 'bookmarks', id: '1', op: 'DELETE', opData: undefined, previousValues: undefined }],
      complete: vi.fn(async () => order.push('complete'))
    }
    await connector.uploadData({ getCrudBatch: async () => batch } as never)
    expect(order).toEqual(['submit', 'complete', 'ack:1'])
  })

  it('reports where credentials came from, once per shared fetch', async () => {
    const onCredentials = vi.fn()
    let release!: () => void
    const gate = new Promise<void>(resolve => {
      release = resolve
    })
    const fetchToken = vi.fn(async () => {
      await gate
      return { token: jwtWithExp(Math.floor(Date.now() / 1000) + 3600), endpoint: 'https://powersync.test' }
    })
    const connector = createConnector({ fetchToken, uploadChanges: vi.fn(), onCredentials })
    const shared = Promise.all([connector.fetchCredentials(), connector.fetchCredentials()])
    release()
    await shared
    await connector.fetchCredentials()
    expect(onCredentials.mock.calls.map(([source]) => source)).toEqual(['api', 'cache'])
    expect(typeof onCredentials.mock.calls[0]![1]).toBe('number')
  })

  it('reports the acknowledgement after a submitted batch completes', async () => {
    const order: string[] = []
    const connector = createConnector({
      fetchToken: vi.fn(),
      uploadChanges: vi.fn(async () => {
        order.push('submit')
      }),
      onAcknowledged: (size: number) => order.push(`ack:${size}`)
    })
    const batch = {
      crud: [{ table: 'bookmarks', id: '1', op: 'DELETE', opData: undefined, previousValues: undefined }],
      complete: vi.fn(async () => order.push('complete'))
    }
    await connector.uploadData({ getCrudBatch: async () => batch } as never)
    expect(order).toEqual(['submit', 'complete', 'ack:1'])
  })

  it('tags a failed local acknowledgement and a failed token request with their step and phase', async () => {
    const errors: unknown[] = []
    const connector = createConnector({
      fetchToken: vi.fn(async () => {
        throw new Error('token backend down')
      }),
      uploadChanges: vi.fn(async () => {}),
      onError: error => errors.push(error)
    })
    const batch = {
      crud: [{ table: 'bookmarks', id: '1', op: 'DELETE', opData: undefined, previousValues: undefined }],
      complete: vi.fn(async () => {
        throw new Error('disk full')
      })
    }
    await expect(connector.uploadData({ getCrudBatch: async () => batch } as never)).rejects.toMatchObject({ message: 'disk full', step: 'acknowledge' })
    expect(errors).toEqual([expect.objectContaining({ step: 'acknowledge' })])
    await expect(connector.fetchCredentials()).rejects.toMatchObject({ phase: 'token' })
  })

  it('coalesces concurrent retries for the same rejected token', async () => {
    let authToken: string | undefined = jwtWithExp(Math.floor(Date.now() / 1000) + 60)
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }))
    const connector = createConnector({
      fetchToken: () =>
        fetchSyncCredentials({
          baseUrl: 'https://api.test',
          authToken,
          onUnauthorized: () => {
            authToken = undefined
          }
        }),
      uploadChanges: vi.fn()
    })

    await Promise.all([connector.fetchCredentials(), connector.fetchCredentials(), connector.fetchCredentials()])
    await connector.fetchCredentials()

    expect(fetchMock).toHaveBeenCalledOnce()
  })
})

describe('PowerSync endpoint race', () => {
  const A = 'https://a.powersync.test'
  const B = 'https://b.powersync.test'
  const syncJwt = (sub: string, expMs: number) => `header.${btoa(JSON.stringify({ sub, exp: Math.floor(expMs / 1000) }))}.signature`
  const cache = (endpoints?: string[], expMs = Date.now() + 60 * 60_000, sub = 'user-a') =>
    localStorage.setItem(CREDS_STORAGE_KEY, JSON.stringify({ token: syncJwt(sub, expMs), endpoint: A, ...(endpoints ? { endpoints } : {}), expMs }))
  const probes = (answers: Record<string, number | 'fail'>) => {
    const calls: string[] = []
    const probe = vi.fn(async (url: string, init: { signal: AbortSignal }) => {
      calls.push(url)
      const answer = answers[url.replace('/probes/liveness', '')]
      if (answer === 'fail') throw new TypeError('network')
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, answer ?? 60_000)
        init.signal.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
        })
      })
      return { ok: true, status: 200, text: async () => '' }
    })
    return { probe, calls }
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('hands the SDK the fastest endpoint and probes without a token', async () => {
    cache([A, B])
    const { probe, calls } = probes({ [A]: 300, [B]: 100 })
    const onEndpointRace = vi.fn()
    const connector = createConnector({ fetchToken: vi.fn(), uploadChanges: vi.fn(), probe, onEndpointRace })
    const credentials = connector.fetchCredentials()
    await vi.advanceTimersByTimeAsync(100)
    await expect(credentials).resolves.toMatchObject({ endpoint: B })
    expect(calls).toEqual([`${A}/probes/liveness`, `${B}/probes/liveness`])
    expect(JSON.stringify(probe.mock.calls)).not.toContain('Token')
    expect(onEndpointRace).toHaveBeenCalledOnce()
  })

  it('reuses a prewarmed race for the first attempt only', async () => {
    cache([A, B])
    const { probe } = probes({ [A]: 50, [B]: 200 })
    const connector = createConnector({ fetchToken: vi.fn(), uploadChanges: vi.fn(), probe })
    connector.prewarm()
    expect(probe).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(50)
    await expect(connector.fetchCredentials()).resolves.toMatchObject({ endpoint: A })
    expect(probe).toHaveBeenCalledTimes(2)
    const second = connector.fetchCredentials()
    await vi.advanceTimersByTimeAsync(50)
    await second
    expect(probe).toHaveBeenCalledTimes(4)
  })

  it('shares one race between concurrent SDK callers', async () => {
    cache([A, B])
    const { probe } = probes({ [A]: 50, [B]: 200 })
    const onEndpointRace = vi.fn()
    const connector = createConnector({ fetchToken: vi.fn(), uploadChanges: vi.fn(), probe, onEndpointRace })
    const both = Promise.all([connector.fetchCredentials(), connector.fetchCredentials()])
    await vi.advanceTimersByTimeAsync(50)
    await both
    expect(probe).toHaveBeenCalledTimes(2)
    expect(onEndpointRace).toHaveBeenCalledOnce()
  })

  it('races the cached list while a new token is fetched', async () => {
    cache([A, B], Date.now() + 60_000)
    const { probe } = probes({ [A]: 400, [B]: 100 })
    const fetchToken = vi.fn(async () => {
      expect(probe).toHaveBeenCalledTimes(2)
      await new Promise(resolve => setTimeout(resolve, 50))
      return { token: syncJwt('user-a', Date.now() + 86_400_000), endpoint: A, endpoints: [A, B] }
    })
    const connector = createConnector({ fetchToken, uploadChanges: vi.fn(), probe })
    const credentials = connector.fetchCredentials()
    await vi.advanceTimersByTimeAsync(100)
    expect(fetchToken).toHaveBeenCalledOnce()
    await expect(credentials).resolves.toMatchObject({ endpoint: B })
    expect(probe).toHaveBeenCalledTimes(2)
    expect(JSON.parse(localStorage.getItem(CREDS_STORAGE_KEY)!).endpoints).toEqual([A, B])
  })

  it('treats a cache entry written before the endpoint list as a single endpoint', async () => {
    cache()
    const { probe } = probes({})
    const connector = createConnector({ fetchToken: vi.fn(), uploadChanges: vi.fn(), probe })
    connector.prewarm()
    await expect(connector.fetchCredentials()).resolves.toMatchObject({ endpoint: A })
    expect(probe).not.toHaveBeenCalled()
  })

  it('fails the attempt as connect, not token, when no endpoint answers, and keeps the credentials', async () => {
    cache([A, B])
    const { probe } = probes({ [A]: 'fail', [B]: 'fail' })
    const onCredentialsFailed = vi.fn()
    const onEndpointRaceFailed = vi.fn()
    const connector = createConnector({ fetchToken: vi.fn(), uploadChanges: vi.fn(), probe, onCredentialsFailed, onEndpointRaceFailed })
    await expect(connector.fetchCredentials()).rejects.toMatchObject({ name: 'PowerSyncEndpointRaceError', phase: 'connect', stage: 'endpoint_race' })
    expect(onEndpointRaceFailed).toHaveBeenCalledOnce()
    expect(onCredentialsFailed).not.toHaveBeenCalled()
    expect(localStorage.getItem(CREDS_STORAGE_KEY)).not.toBeNull()
  })

  it('fails after ten seconds when no endpoint answers', async () => {
    cache([A, B])
    const { probe } = probes({})
    const connector = createConnector({ fetchToken: vi.fn(), uploadChanges: vi.fn(), probe })
    const credentials = connector.fetchCredentials()
    const settled = vi.fn()
    credentials.catch(settled)
    await vi.advanceTimersByTimeAsync(9_999)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await expect(credentials).rejects.toMatchObject({ stage: 'endpoint_race' })
  })

  it('does not report or reuse a prewarmed race after an account switch', async () => {
    cache([A, B], Date.now() + 60 * 60_000, 'user-a')
    const { probe } = probes({ [A]: 300, [B]: 100 })
    const onEndpointRace = vi.fn()
    const connector = createConnector({ fetchToken: vi.fn(), uploadChanges: vi.fn(), probe, onEndpointRace })
    connector.prewarm()
    cache([A, B], Date.now() + 60 * 60_000, 'user-b')
    await vi.advanceTimersByTimeAsync(100)
    expect(onEndpointRace).not.toHaveBeenCalled()
    const credentials = connector.fetchCredentials()
    await vi.advanceTimersByTimeAsync(100)
    await expect(credentials).resolves.toMatchObject({ endpoint: B })
    expect(probe).toHaveBeenCalledTimes(4)
    expect(onEndpointRace).toHaveBeenCalledOnce()
  })
})
