import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

test('keeps the saved-page check and notification dot independent across a worker restart', async () => {
  const stored: Record<string, unknown> = {}
  const setIcon = vi.fn<(details: unknown) => Promise<void>>().mockResolvedValue(undefined)
  vi.stubGlobal('browser', {
    action: { setIcon },
    runtime: {
      getManifest: () => ({ action: { default_icon: { 32: 'icon/32.png' } } }),
      getURL: () => 'chrome-extension://fixture/'
    },
    storage: { session: { get: async () => structuredClone(stored), set: async (values: object) => Object.assign(stored, structuredClone(values)) } }
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response()))
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close: vi.fn() })))
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() {
      const drawn: string[] = []
      return {
        fillStyle: '',
        strokeStyle: '',
        drawImage() {},
        beginPath() {},
        arc() {},
        moveTo() {},
        lineTo() {},
        fill() { drawn.push(this.fillStyle) },
        stroke() { drawn.push(this.strokeStyle) },
        getImageData() { return drawn }
      }
    }
  })

  const { BrowserService } = await import('../src/entrypoints/background/browserService')
  await BrowserService.setToolbarBookmarkSaved(4, true)
  expect(setIcon).toHaveBeenLastCalledWith({ tabId: 4, imageData: { 32: expect.arrayContaining(['#9A5233']) } })
  vi.resetModules()
  const { BrowserService: restarted } = await import('../src/entrypoints/background/browserService')
  restarted.setToolbarNotificationDot(true)
  await vi.waitFor(() => expect(setIcon).toHaveBeenLastCalledWith({
    tabId: 4, imageData: { 32: expect.arrayContaining(['#F57F59', '#9A5233']) }
  }))

  await restarted.setToolbarBookmarkSaved(4, false)
  expect(setIcon).toHaveBeenLastCalledWith({ tabId: 4, imageData: { 32: ['#F57F59', '#71351f'] } })
  restarted.setToolbarNotificationDot(false)
  await vi.waitFor(() => expect(setIcon).toHaveBeenLastCalledWith({ tabId: 4, path: { 32: 'icon/32.png' } }))
})
