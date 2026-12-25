// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  registerSW: vi.fn(),
  fetch: vi.fn(),
  standalone: false,
  changeListeners: [] as Array<(event: { matches: boolean }) => void>
}))

vi.mock('virtual:pwa-register', () => ({ registerSW: state.registerSW }))

const start = async () => {
  vi.resetModules()
  const plugin = (await import('~~/app/plugins/pwa-register.client')).default
  return (await plugin.setup!({} as never)) as { provide: { pwa: { isPWAInstalled: boolean } } }
}
const options = () => state.registerSW.mock.calls[0][0] as { immediate: boolean; onNeedReload: () => void; onRegisterError: (error: unknown) => void }

beforeEach(() => {
  vi.clearAllMocks()
  state.standalone = false
  state.changeListeners = []
  vi.stubGlobal('$fetch', state.fetch)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(display-mode: standalone)' && state.standalone,
    addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => state.changeListeners.push(listener)
  }))
  if (!('serviceWorker' in navigator)) Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {} })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PWA registration plugin', () => {
  it('registers the worker immediately and skips build checks and reloads on worker activation', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    await start()
    expect(state.registerSW).toHaveBeenCalledOnce()
    expect(options().immediate).toBe(true)
    options().onNeedReload()
    expect(state.fetch).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
    expect(() => options().onRegisterError(new Error('blocked'))).not.toThrow()
  })

  it('provides isPWAInstalled from display-mode standalone and follows a later switch to it', async () => {
    const { provide } = await start()
    expect(provide.pwa.isPWAInstalled).toBe(false)
    state.changeListeners.forEach(listener => listener({ matches: true }))
    expect(provide.pwa.isPWAInstalled).toBe(true)
    state.standalone = true
    expect((await start()).provide.pwa.isPWAInstalled).toBe(true)
  })

  it('treats iOS home-screen launches as installed', async () => {
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    try {
      expect((await start()).provide.pwa.isPWAInstalled).toBe(true)
    } finally {
      Reflect.deleteProperty(navigator, 'standalone')
    }
  })

  it('still provides $pwa when registration throws', async () => {
    state.registerSW.mockImplementationOnce(() => {
      throw new Error('unsupported')
    })
    expect((await start()).provide.pwa.isPWAInstalled).toBe(false)
  })
})
