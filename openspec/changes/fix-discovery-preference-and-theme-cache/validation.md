# Validation

## Requested outcome

Fix the open Important review findings on promotion pull request #824 on `dev`:

- A failed Collection preference read no longer discards a usable saved-article preference: **verified** (domain tests over the real service with a PGlite database and stubbed vector reads).
- The anonymous `/discovery` edge copy no longer serves one theme's HTML to a visitor with another theme: **partial**. Verified for the key logic (unit tests with a stubbed edge cache) and for the client effect of serving a mismatched copy (browser run below). The Cloudflare edge cache itself was not exercised.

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

The `<html>` element and the `theme-color` meta were the same in both, so the HTML differs only in the payload.

### Browser run: what a mismatched copy does

A local proxy stood in for the edge copy: it served a fixed captured `/discovery` HTML (port 3124: rendered without a theme cookie; port 3125: rendered with `slax-color-mode=dark`) and forwarded every other request, including the Vite websocket, to the dev server. A recorder script injected at the top of `<head>` logged `<html>` attribute changes, the body background on every animation frame, and writes to the `slax-color-mode` cookie. Chrome ran in an isolated browser context, and each page was observed for 8 seconds after load.

- Light-preference visitor served the dark copy (before this fix): the page painted light throughout (`rgb(250, 248, 242)`), but the cookie was written to `dark` at 2483 ms and back to `light` at 3070 ms.
- Dark-preference visitor served the light copy (before this fix): the page painted dark throughout (`rgb(20, 18, 16)`), but the cookie was written to `light` at 1690 ms and back to `dark` at 2007 ms.
- Dark-preference visitor served the dark copy, and light-preference visitor served the light copy (what this fix guarantees): the page painted in the visitor's theme and the cookie was never written.

So a mismatched copy does not cause a visible wrong-theme flash: the inline color-mode script sets the `<html>` attributes from the cookie before hydration, and the client plugin's value watcher is registered after the payload preference is applied. What it does cause is a transient overwrite of the visitor's stored theme preference and a wrong color-mode state during hydration. A visitor who leaves within that window keeps the wrong theme. The theme-aware key removes this.

## Human hands-on acceptance

daguang (change requester), 2026-12-15 18:05 CST, in a local browser against the running environment above: opened `/discovery` through both proxies with a dark theme cookie and compared the mismatched copy (port 3124) with the matching copy (port 3125). Accepted as is; nothing was adjusted.

## Not verified

- The Cloudflare edge cache (`caches.default`) is not available in the Nuxt dev server, so the store, hit and bypass paths were exercised only through unit tests with a stubbed cache, and the browser run substituted a local proxy for it.
- The API change was not exercised against a running API with real Vectorize, because a failure of one preference read cannot be induced there on demand.
