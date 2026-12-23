import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const require = createRequire(import.meta.url)
const runtimeRequire = createRequire(require.resolve('wrangler/package.json'))
const { Miniflare } = runtimeRequire('miniflare')
const { build } = runtimeRequire('esbuild')
const root = fileURLToPath(new URL('../../../', import.meta.url))

test('workerd times slow images and reuses the signed edge cache after real R2 image hits', async () => {
  const bundled = await build({
    stdin: {
      contents: `
        import { handleImageProxy } from './src/handler/http/imageProxy';
        import { hashMD5, hashSHA256 } from './src/utils/strings';
        import { applyCacheHeaders } from './src/middleware/cacheHeaders';
        export default { async fetch(request, env, execution) {
          const prefix = 'https://image-cache-fixture.invalid/static/image';
          if (new URL(request.url).pathname === '/static/image') {
            const ctx = { env: { ...env, IMAGER_CHECK_DIGST_SALT: 'fixture-salt', PROXY_IMAGE_PREFIX: prefix }, execution };
            return applyCacheHeaders(await handleImageProxy(ctx, request), request);
          }
          if (new URL(request.url).pathname === '/timing') {
            const events = [], results = [], pending = [];
            const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
            const u = encodeURIComponent('https://images.example/slow.png');
            const url = prefix + '?' + new URLSearchParams({ u, r: '', d: await hashMD5(u + 'fixture-salt') });
            const originalInfo = console.info;
            const originalFetch = globalThis.fetch;
            const cache = caches.default;
            const originalMatch = cache.match;
            let gets = 0, fetches = 0;
            try {
              console.info = (name, event) => events.push({ name, ...event });
              globalThis.fetch = async () => {
                fetches++;
                await delay(100);
                return new Response(new ReadableStream({ async pull(controller) {
                  await delay(450);
                  controller.enqueue(new TextEncoder().encode('slow image'));
                  controller.close();
                } }), { headers: { 'Content-Type': 'image/png' } });
              };
              const ctx = {
                env: { IMAGER_CHECK_DIGST_SALT: 'fixture-salt', OSS: {
                  get: async key => {
                    if (++gets === 2) await delay(550);
                    return env.OSS.get(key);
                  },
                  put: (...args) => env.OSS.put(...args)
                } },
                execution: { waitUntil: operation => pending.push(operation) }
              };
              // Miss both stores, drop the edge entry for an R2 hit, then reuse its cache fill.
              for (const ray of ['abcdef01-HKG', 'abcdef02-HKG', 'abcdef03-HKG']) {
                const req = new Request(url, { headers: { 'CF-Ray': ray } });
                const res = await handleImageProxy(ctx, req);
                const used = res.bodyUsed;
                results.push({ used, status: res.status, text: await res.text(), events: events.length });
                await Promise.all(pending);
                if (results.length === 1) await cache.delete(url);
                if (results.length === 2) cache.match = async key => {
                  await delay(550);
                  return originalMatch.call(cache, key);
                };
              }
              return Response.json({ events, results, gets, fetches });
            } finally {
              console.info = originalInfo;
              globalThis.fetch = originalFetch;
              cache.match = originalMatch;
            }
          }
          const results = [];
          for (const mode of ['', 'rss']) {
            const u = encodeURIComponent('https://images.example/cover.png');
            const query = new URLSearchParams({ u, r: '', d: await hashMD5(u + 'fixture-salt' + mode), ...(mode ? { m: mode } : {}) });
            const url = 'https://image-cache-fixture.invalid/static/image?' + query;
            const key = (mode ? 'rss-image/' : 'image/') + await hashSHA256(u);
            await env.OSS.put(key, 'native-r2-image', { httpMetadata: { contentType: 'image/png' } });
            const pending = [];
            let r2Gets = 0;
            const ctx = { env: { IMAGER_CHECK_DIGST_SALT: 'fixture-salt', OSS: { get: key => { r2Gets++; return env.OSS.get(key); } } }, execution: { waitUntil: operation => pending.push(operation) } };
            const first = await handleImageProxy(ctx, new Request(url));
            const firstBody = await first.text();
            await Promise.all(pending);
            const cached = await caches.default.match(url);
            if (!cached) throw new Error('R2 hit did not populate the native Cache API');
            const cachedBody = await cached.text();
            const second = await handleImageProxy(ctx, new Request(url));
            const secondBody = await second.text();
            results.push({ mode, firstStatus: first.status, secondStatus: second.status, firstBody, cachedBody, secondBody, r2Gets, cacheControl: second.headers.get('Cache-Control'), mime: second.headers.get('Content-Type') });
          }
          return Response.json(results);
        }};
      `,
      resolveDir: root,
      loader: 'ts'
    },
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
    alias: { '@': fileURLToPath(new URL('../../../src', import.meta.url)) },
    logLevel: 'silent'
  })
  const runtime = new Miniflare({
    telemetry: { enabled: false },
    cf: false,
    inspectorPort: 0,
    workers: [{ config: {
      name: 'image-cache-fixture',
      type: 'worker',
      compatibilityDate: '2026-08-01',
      manifest: { mainModule: 'worker.mjs', modulesRoot: root, modules: { 'worker.mjs': { type: 'esm', contents: bundled.outputFiles[0].text } } },
      env: { OSS: { type: 'r2', name: 'image-cache-fixture-only' } }
    } }]
  })
  try {
    const timed = await runtime.dispatchFetch('https://image-cache-fixture.invalid/timing')
    const payload = await timed.text()
    expect(timed.status, payload).toBe(200)
    const timings = JSON.parse(payload)
    expect(timings.results).toEqual([1, 2, 3].map(events => ({ used: false, status: 200, text: 'slow image', events })))
    expect(timings.gets).toBe(2)
    expect(timings.fetches).toBe(1)
    expect(timings.events).toMatchObject([
      { name: 'image.timing', source: 'upstream', ray_id: 'abcdef01-HKG' },
      { name: 'image.timing', source: 'r2', ray_id: 'abcdef02-HKG' },
      { name: 'image.timing', source: 'cache', ray_id: 'abcdef03-HKG' }
    ])
    expect(timings.events[0].upstream_response_ms).toBeGreaterThanOrEqual(90)
    expect(timings.events[0].upstream_body_ms).toBeGreaterThanOrEqual(440)
    expect(timings.events[1].r2_get_ms).toBeGreaterThanOrEqual(500)
    expect(timings.events[2].cache_match_ms).toBeGreaterThanOrEqual(500)

    const response = await runtime.dispatchFetch('https://image-cache-fixture.invalid/check')
    const body = await response.text()
    expect(response.status, body).toBe(200)
    const results = JSON.parse(body)
    expect(results).toHaveLength(2)
    for (const result of results) {
      expect(result).toMatchObject({ firstStatus: 200, secondStatus: 200, firstBody: 'native-r2-image', cachedBody: 'native-r2-image', secondBody: 'native-r2-image', r2Gets: 1, mime: 'image/png' })
      expect(result.cacheControl).toContain('public')
      const { createHash } = await import('node:crypto')
      const signed = (source: string, r: string) => {
        const u = encodeURIComponent(source)
        const d = createHash('md5').update(u + r + 'fixture-salt' + result.mode).digest('hex')
        return new URL('https://image-cache-fixture.invalid/static/image?' + new URLSearchParams({ u, r, d, ...(result.mode ? { m: result.mode } : {}) }))
      }
      const inner = signed('https://images.example/cover.png', 'https://x.com/inner')
      const outer = signed(inner.href, 'https://x.com/outer')
      const endpoint = await runtime.ready
      for (const url of [outer, inner]) {
        const res = await fetch(new URL(url.pathname + url.search, endpoint), { redirect: 'manual' })
        expect(res.status).toBe(200)
        expect(res.headers.get('Location')).toBeNull()
        expect(res.headers.get('Content-Type')).toBe('image/png')
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=2592000, immutable')
        expect(await res.text()).toBe('native-r2-image')
      }
    }
  } finally {
    await runtime.dispose()
  }
})
