# Validation

## Requested outcome

Fix the open Important review findings on promotion pull request #824 on `dev`:

- A failed Collection preference read no longer discards a usable saved-article preference: **verified** (domain tests over the real service with a PGlite database and stubbed vector reads).
- The anonymous `/discovery` edge copy no longer serves one theme's HTML to a visitor with another theme: **partial**. The key logic is verified by unit tests with a stubbed edge cache, and a running Web server confirmed that the rendered HTML differs by theme cookie. The edge cache itself and the client-side flash were not exercised (see below).

The `decodeDiscoveryVectors` Nit from the same pull request is intentionally out of scope; see the pull request body.

## Automated checks

- API `pnpm test` (full suite): 4817 passed, 184 skipped; two files failed only in the parallel full run (`test/script/workerTopology.test.ts` on an esbuild warning, `test/script/generatorPaths.test.ts` on a `spawnSync pnpm ETIMEDOUT`). Both passed when re-run alone (37 tests), and neither touches the changed code.
- API `test/domain/collectionDiscovery.test.ts`, `test/utils/discoveryRanking.test.ts`, `test/handler/http/contentRecommendationController.test.ts`, `test/script/layerArchitecture.test.ts`: 132 passed.
- API `pnpm typecheck` and ESLint on the changed files: pass (one existing warning on `_limit`).
- Web `vitest run` (full suite): 3626 passed; `tests/unit/utils/errorLog.spec.ts` and `tests/unit/utils/chatbot.spec.ts` failed only in the full run and passed when re-run alone (73 tests). Neither touches the changed code.
- Web `tests/unit/server/discoveryCache.spec.ts`: 8 passed, including the new dark-theme key and unrecognized-cookie cases.
- Web type check (`vue-tsc --noEmit -p .nuxt/tsconfig.app.json`, as `pnpm typecheck` runs it) and ESLint on `server/` and the changed spec: pass.
- `openspec validate --all --strict`: pass.
- With the source changes reverted and the new tests kept, two new domain tests and three edge-copy tests fail, so the tests cover the fixes.

## Running environment

A Nuxt dev server for `apps/web` from this branch, with a local stub that answers `/v1/recommendations/discovery` with an empty page (substituted for the API). Two anonymous `GET /discovery` requests with `Accept-Language: zh-CN`:

- Without a theme cookie, the `__NUXT_DATA__` payload's `color-mode` state was `{ preference: 'light', value: 'light', unknown: true }`.
- With `slax-color-mode=dark`, it was `{ preference: 'dark', value: 'light', unknown: true }`.

The `<html>` element and the `theme-color` meta were the same in both, so the HTML differs only in the payload. In `@nuxtjs/color-mode` 4.0.1, the client plugin starts from the payload state, applies its preference through a `watch(..., { immediate: true })`, and writes it to the theme cookie, until `app:mounted` restores the preference that the inline script read from the visitor's cookie. A cached copy rendered for another theme therefore switches the page to that theme until mount. The theme-aware key prevents this.

## Not verified

- The Cloudflare edge cache (`caches.default`) is not available in the Nuxt dev server, so the store, hit and bypass paths were exercised only through unit tests with a stubbed cache.
- The client-side wrong-theme flash was inferred from the module source and the payload difference. It was not observed in a browser, because reproducing it requires serving a cached copy rendered for another theme.
- The API change was not exercised against a running API with real Vectorize, because a failure of one preference read cannot be induced there on demand.
