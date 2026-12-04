import { describe, expect, test, vi } from 'vitest'
vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }))
vi.mock('@cloudflare/puppeteer', () => ({ default: {}, connect: vi.fn() }))
import entry from '@/entry/browser/index'

const env = (response: Response) => {
  const fetch = vi.fn().mockResolvedValue(response)
  const idFromName = vi.fn((name: string) => `id:${name}`)
  const get = vi.fn(() => ({ fetch }))
  return { env: { SLAX_BROWSER: { idFromName, get } } as unknown as Env, fetch, idFromName, get }
}

describe('Browser entry', () => {
  test('routes screenshots to the single main object and returns the JPEG bytes unchanged', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff])
    const h = env(new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } }))
    const response = await entry.fetch(new Request('https://browser.internal/screenshot', { method: 'POST', body: '<p>x</p>' }), h.env, {} as ExecutionContext)
    expect(h.idFromName).toHaveBeenCalledExactlyOnceWith('main')
    expect(h.fetch.mock.calls[0][0]).toBe('http://view/screenshot')
    expect(response.headers.get('Content-Type')).toBe('image/jpeg')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(jpeg)
  })

  test('reports a failed screenshot with the object status', async () => {
    const h = env(new Response('render failed', { status: 500 }))
    const response = await entry.fetch(new Request('https://browser.internal/screenshot', { method: 'POST', body: '<p>x</p>' }), h.env, {} as ExecutionContext)
    expect(response.status).toBe(500)
  })

  test('sends headless capture to the same main object', async () => {
    const h = env(Response.json({ data: { content: '<p>x</p>', url: 'https://example.com/', title: '' } }))
    await entry.fetch(new Request('https://example.com/', { method: 'POST' }), h.env, {} as ExecutionContext)
    expect(h.idFromName).toHaveBeenCalledExactlyOnceWith('main')
  })
})
