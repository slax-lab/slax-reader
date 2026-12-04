import { afterEach, describe, expect, test, vi } from 'vitest'
const puppeteerMocks = vi.hoisted(() => ({ sessions: vi.fn(), launch: vi.fn(), connect: vi.fn() }))
vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }))
vi.mock('@cloudflare/puppeteer', () => ({ default: { sessions: puppeteerMocks.sessions, launch: puppeteerMocks.launch }, connect: puppeteerMocks.connect }))
import { SlaxBrowser } from '@/utils/browser'

afterEach(() => vi.resetAllMocks())

const harness = () => {
  const storage = { setAlarm: vi.fn().mockResolvedValue(undefined), deleteAlarm: vi.fn().mockResolvedValue(undefined) }
  const browser = { close: vi.fn().mockResolvedValue(undefined) }
  puppeteerMocks.sessions.mockResolvedValue([])
  puppeteerMocks.launch.mockResolvedValue(browser)
  const service = new SlaxBrowser({ storage } as never, { BROWSER: {} } as Env)
  const gates: Array<() => void> = []
  vi.spyOn(service, 'screenshotFunction').mockImplementation(async () => {
    await (service as any).getBrowser()
    await new Promise<void>(resolve => gates.push(resolve))
    return new Response('jpeg')
  })
  const shot = () => service.fetch(new Request('https://browser.internal/screenshot', { method: 'POST', body: '<p>x</p>' }))
  return { service, storage, browser, gates, shot }
}

describe('browser idle lifecycle', () => {
  test('overlapping tasks share one browser and the idle alarm is armed only after the last one ends', async () => {
    const h = harness()
    const first = h.shot()
    const second = h.shot()
    await vi.waitFor(() => expect(h.gates).toHaveLength(2))
    expect(puppeteerMocks.launch).toHaveBeenCalledOnce()
    expect(puppeteerMocks.launch).toHaveBeenCalledWith({})
    expect(h.storage.deleteAlarm).toHaveBeenCalledTimes(2)
    h.gates[0]()
    await first
    expect(h.storage.setAlarm).not.toHaveBeenCalled()
    await h.service.alarm()
    expect(h.browser.close).not.toHaveBeenCalled()
    const before = Date.now()
    h.gates[1]()
    await second
    expect(h.storage.setAlarm).toHaveBeenCalledOnce()
    const [at] = h.storage.setAlarm.mock.calls[0]
    expect(at - before).toBeGreaterThanOrEqual(SlaxBrowser.idle_close_delay)
    expect(at - before).toBeLessThan(SlaxBrowser.idle_close_delay + 1000)
    await h.service.alarm()
    expect(h.browser.close).toHaveBeenCalledOnce()
  })

  test('reuses only a session no other object holds, and launches when connecting fails', async () => {
    const h = harness()
    const connected = { close: vi.fn().mockResolvedValue(undefined) }
    puppeteerMocks.sessions.mockResolvedValue([{ sessionId: 'held', connectionId: 'other' }, { sessionId: 'free' }])
    puppeteerMocks.connect.mockResolvedValue(connected)
    await expect((h.service as any).getBrowser()).resolves.toBe(connected)
    expect(puppeteerMocks.connect).toHaveBeenCalledExactlyOnceWith({}, 'free')
    expect(puppeteerMocks.launch).not.toHaveBeenCalled()

    const retry = harness()
    puppeteerMocks.sessions.mockResolvedValue([{ sessionId: 'free' }])
    puppeteerMocks.connect.mockRejectedValue(new Error('session gone'))
    await expect((retry.service as any).getBrowser()).resolves.toBe(retry.browser)
    expect(puppeteerMocks.launch).toHaveBeenCalledExactlyOnceWith({})

    const held = harness()
    puppeteerMocks.sessions.mockResolvedValue([{ sessionId: 'held', connectionId: 'other' }])
    puppeteerMocks.connect.mockClear()
    await expect((held.service as any).getBrowser()).resolves.toBe(held.browser)
    expect(puppeteerMocks.connect).not.toHaveBeenCalled()
  })

  test('a task after the browser closed launches a new one, and reuse does not re-arm the alarm', async () => {
    const h = harness()
    const run = async () => {
      const task = h.shot()
      await vi.waitFor(() => expect(h.gates.length).toBeGreaterThan(0))
      h.gates.shift()!()
      return task
    }
    await run()
    await run()
    expect(puppeteerMocks.launch).toHaveBeenCalledOnce()
    expect(h.storage.setAlarm).toHaveBeenCalledTimes(2)
    await h.service.alarm()
    await run()
    expect(puppeteerMocks.launch).toHaveBeenCalledTimes(2)
  })
})
