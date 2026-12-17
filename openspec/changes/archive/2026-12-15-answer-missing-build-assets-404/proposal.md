# Answer missing build assets with 404

## Why

Production (read-only, 2026-12-01): a request for any file under `https://r.slax.com/_nuxt/` that the current deployment does not contain returns the application shell with status 200 and `Cache-Control: public, max-age=31536000, immutable` (`cf-cache-status: HIT` on the second request). Cloudflare Pages treats a project without a `404.html` as a single-page application and serves the root for any unmatched path; the build's `_headers` rule then applies the immutable asset cache to that HTML. A missing `builds/meta/<id>.json` likewise answers HTML, which Nuxt's build-manifest check rejects as `NUXT_E5004`.

`retain-web-build-assets` keeps the last seven days of earlier builds' files, which covers most open pages; the client-error lake still records `Failed to fetch dynamically imported module` (6 sessions) and `NUXT_E5004` (4 sessions) in November for files outside that window or not in it. For those requests the browser receives HTML that looks like a successful response, so the module load fails with a parse or MIME error instead of a clean miss, and the HTML may be cached at the edge under the asset's URL until the next release purge.

## What Changes

- The Web build writes `/_nuxt/404.html`. Pages serves the nearest `404.html` with status 404 for a missing file in its directory, so a missing `/_nuxt/` file answers 404 with `no-store`; navigation routes and every existing asset keep their current responses.
- The page is excluded from the build asset index and from valid asset paths, so release retention neither lists nor recovers it.

## Capabilities

### Modified Capabilities

- `web-pages-release`: a missing build asset answers 404 instead of the application shell.

## Impact

`tooling/build-assets.mjs` and its test, and one line in the `apps/web/nuxt.config.ts` Nitro `compiled` hook. No runtime application code, API, data or UI change. Single-page routing outside `/_nuxt/` is unchanged.
