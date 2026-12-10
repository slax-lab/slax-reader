// @vitest-environment happy-dom
import { injectSpeedtestRace } from '../../../server/utils/speedtestRace'

import * as h3 from 'h3'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const config = vi.hoisted(() => ({ app: { cdnURL: '', buildAssetsDir: '/_nuxt/' }, assetMirrorUrl: 'https://mirror.example' }))
// Server plugins resolve the auto-imported runtime config through the Nuxt app module in this test environment.
vi.mock('#app/nuxt', async original => ({ ...(await original<Record<string, unknown>>()), useRuntimeConfig: () => config }))

const head = [
  '<meta charset="utf-8"><link rel="icon" href="/favicon.ico">',
  '<script type="importmap">{"imports":{"#entry":"/_nuxt/entry1.js"}}</script>',
  '<link rel="stylesheet" href="/_nuxt/entry.abc.css" crossorigin><link rel="stylesheet" href="/_nuxt/request.def.css" crossorigin>',
  '<link rel="modulepreload" as="script" crossorigin href="/_nuxt/entry1.js"><link rel="modulepreload" as="script" crossorigin href="/_nuxt/chunk2.js">',
  '<link rel="prefetch" as="script" crossorigin href="/_nuxt/other3.js"><link rel="preload" as="font" crossorigin href="/_nuxt/font.woff2">',
  '<script type="module" src="/_nuxt/entry1.js" crossorigin></script>'
].join('')

const manifestOf = (html: string) => JSON.parse(html.match(/window\.__slaxSpeedtest=(\{.*?\});/)![1]!)

describe('injectSpeedtestRace', () => {
  it('replaces the first-screen asset tags with the race loader', () => {
    const html = injectSpeedtestRace(head, 'https://mirror.example/', '/_nuxt/')!
    expect(manifestOf(html)).toEqual({
      mirror: 'https://mirror.example',
      assetsDir: '/_nuxt/',
      entry: '/_nuxt/entry1.js',
      css: ['/_nuxt/entry.abc.css', '/_nuxt/request.def.css'],
      preload: ['/_nuxt/entry1.js', '/_nuxt/chunk2.js']
    })
    expect(html).not.toMatch(/type="importmap"|rel="stylesheet"|rel="modulepreload"|rel="prefetch"|<script type="module"/)
    expect(html).toContain('<link rel="icon" href="/favicon.ico">')
    expect(html).toContain('<link rel="preload" as="font" crossorigin href="/_nuxt/font.woff2">')
    expect(html.indexOf('id="slax-speedtest-race"')).toBeGreaterThan(html.indexOf('<meta charset="utf-8">'))
  })

  it('leaves the page alone when the import map or entry script is missing', () => {
    expect(injectSpeedtestRace(head.replace(/<script type="importmap">.*?<\/script>/, ''), 'https://mirror.example', '/_nuxt/')).toBeUndefined()
    expect(injectSpeedtestRace(head.replace(/<script type="module".*?<\/script>/, ''), 'https://mirror.example', '/_nuxt/')).toBeUndefined()
    expect(injectSpeedtestRace(head.replace('src="/_nuxt/entry1.js"', 'src="https://cdn.example/_nuxt/entry1.js"'), 'https://mirror.example', '/_nuxt/')).toBeUndefined()
  })
})

describe('speedtest-race plugin', () => {
  let render: (html: { head: string[] }, ctx: { event: h3.H3Event }) => void

  beforeAll(async () => {
    Object.assign(globalThis, { getRequestURL: h3.getRequestURL, defineNitroPlugin: (plugin: unknown) => plugin })
    const plugin = (await import('../../../server/plugins/speedtest-race')).default as unknown as (app: { hooks: { hook: (name: string, fn: typeof render) => void } }) => void
    plugin({ hooks: { hook: (_name, fn) => { render = fn } } })
  })

  const run = (path: string) => {
    const html = { head: [head] }
    render(html, { event: h3.createEvent({ headers: { host: 'r.example' }, url: path } as never, {} as never) })
    return html.head.join('')
  }

  it('rewrites only /speedtest', () => {
    expect(run('/speedtest')).toContain('id="slax-speedtest-race"')
    for (const path of ['/', '/login', '/speedtest/extra', '/bookmarks']) expect(run(path)).toBe(head)
  })

  it('does nothing without a mirror', () => {
    config.assetMirrorUrl = ''
    expect(run('/speedtest')).toBe(head)
    config.assetMirrorUrl = 'https://mirror.example'
  })
})
