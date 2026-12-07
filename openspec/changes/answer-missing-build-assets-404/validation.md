# Validation

## Scope

Production access during diagnosis was read-only. The change touches release tooling and the Web build hook; shipped Web output gains one static file. No runtime application code, Extension, CLI, Mobile, API, contract or dependency changes.

## Production diagnosis (read-only)

- `curl https://r.slax.com/_nuxt/doesnotexist123.js` and `…/_nuxt/builds/meta/zzzz.json`: status 200, `text/html`, `Cache-Control: public, max-age=31536000, immutable`, `cf-cache-status: HIT` on repeat.
- Client-error lake, November 2026, production: `Failed to fetch dynamically imported module` in 6 sessions and `NUXT_E5004` in 4 sessions.
- Cloudflare Pages documentation (Serving Pages): without a top-level `404.html`, Pages serves the root for unmatched paths; with one, it serves the nearest `404.html` with status 404.

## Automated checks

- `node --test tooling/build-assets.test.mjs …` and `pnpm test:preflight`: 152 passed, 0 failed (2 build-dependent tests skipped by default).
- `SLAX_TEST_PAGES_BUILD=1 node --test tooling/web-pages-deploy.test.mjs` against the new build: 35 passed, 0 skipped.
- `pnpm web -- build`: passed; `dist/_nuxt/404.html` exists and `dist/_nuxt/build-assets.json` lists 410 assets without it.

## Running-environment exercise

Production build served by `wrangler pages dev`:

| Request | With `/_nuxt/404.html` | Without (current production) |
| --- | --- | --- |
| `/_nuxt/zz-missing.js`, `/_nuxt/zz.wasm`, `/_nuxt/builds/meta/zz-missing.json` | 404, `no-store` | 200 HTML shell, `immutable` |
| An existing `/_nuxt/*.js` | 200 JavaScript, `immutable` | same |
| `/_nuxt/builds/latest.json` | 200 JSON | same |
| `/bookmarks`, `/bookmarks/abc-deep-link`, `/some-unknown-route`, `/x/ext-bridge` | 200 HTML shell | same |

Chrome against the same build: after `/login` loaded, every later `/_nuxt/*.js` request was redirected to a missing file. A client navigation to `/guide` received 404 for its chunks, Nuxt's chunk-error handling reloaded the document at `/guide` (`navigation` type `navigate`), and no page error was raised. Without the page the same chunks returned 200 HTML.

## Human hands-on acceptance

On 2026-12-01 the prepared preview was opened in the requester's own Chrome: the production build of this branch (`pnpm web -- build` with the CI placeholder environment) served by `wrangler pages dev` on `http://127.0.0.1:8801`, beside production. Before the preview, `curl` against it returned 404 with `Cache-Control: no-store` for `/_nuxt/zz-missing.js` and `/_nuxt/builds/meta/zz-missing.json`, and 200 HTML for `/bookmarks` and `/login`; production returned 200 HTML with `max-age=31536000, immutable` for the same missing asset. The requester (daguang) checked `/_nuxt/zz-missing.js` locally and on production and the local `/login` route, and accepted the change with no adjustment requested.

## Declared gaps

- Edge caching of a 404 on the production zone was not exercised; `wrangler pages dev` reproduces Pages asset serving and `_headers`, not the zone cache. After deployment, confirm `curl -I https://r.slax.com/_nuxt/<missing>.js` returns 404 twice without `cf-cache-status: HIT`.
- Legacy iOS 15 browsers that lack import maps (`Module specifier '#entry'`) are unaffected by this change.
