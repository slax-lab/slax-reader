# Validation

## Requested outcome

- **Verified locally:** An eligible article navigation can report its own HTML
  cache result, browser TTFB, final LCP and available phases. The report computes
  the cache group comparison and discloses coverage and sampling.
- **Unverified in production:** The change has not been released. A public article
  request on December 29 returned the existing `x-bcache` value without a RUM
  marker. Production hit/miss distributions, denominator coverage, effective
  sampling and the optimization ranking require post-release events.
- **Verification boundary:** Chrome, Navigation Timing, LCP and the cross-origin
  HTTP requests were real. The running local H3 fixture used the production Web
  cache middleware and response hooks, the client collector and the API intake
  handler. Its HTML, content metadata, Cache API storage and Nuxt lifecycle
  adapter were synthetic. The full deployed Pages/Worker runtime, Web Analytics
  coverage and production LCP overhead remain release checks.

## Running exercise

Run `node apps/web/tests/fixtures/article-loading/article-rum-browser.mjs` from
the repository root with Chrome installed.

- Cold then warm visits to the same text and image fixture returned `store` then
  `hit`. Chrome read `miss` then `hit` from each response and emitted complete,
  additive metrics with the expected LCP candidate. Each visit made a single
  document request. The stored cache response contained no timing marker.
- Changing the fixture metadata yielded `rejected`, an existing cookie yielded
  `bypass`, revocation returned 404 without a marker or event, and clearing
  the local cache yielded another cold miss. These requests had no platform Ray
  ID. The intake received no cookie, authorization or referrer.
- A cancelled soft route transition kept collection active. A successful soft
  transition finalized the original document. A real Chrome back-forward cache
  restore and repeated input created no second event. A simulated initially hidden
  page reported TTFB only. A receiver returning HTTP 503 left the reading page
  interactive and produced no event.
- A fixture observer finalized a soft navigation as Chrome delivered a new,
  larger image candidate. The original collector sent the preceding text
  candidate. The corrected collector drained its queued record and sent the image
  once. A real conditional reload served HTTP 304 with the old document marker
  still accessible. The browser collector reported its cache result as unknown.
  A network-only service worker claimed the page for a subsequent online load.
  The real Navigation Timing entry showed worker participation and retained the
  network response's fresh hit marker. A separate history traversal with BFCache
  disabled reused browser-cached HTML through that worker and reported unknown
  despite the retained miss marker. A simulated Nuxt redirect completed before
  collector setup produced no observation for the departed article. The route-hook
  assertion fails when the guard is removed.
- A separate Nuxt 4.5.2 development fixture used the default page router with
  the production collector. A real Chrome article load emitted its miss marker,
  text LCP and additive timings. The Nuxt fixture used a synthetic HTML page,
  document header and intake route.
- The bundled fixture client measured about 4.4 kB minified, including the test
  adapter. This is a local bundle measurement. Production timing impact was
  outside the fixture's scope.
- The Web browserslist includes Chrome and Edge 94-96 and Firefox 93-103, which
  lack `Array.prototype.findLast`. A temporary copy of the Chrome fixture deleted
  that method before page scripts ran. With the original collector it timed out
  without an observation, because finalization threw. vue-router runs after-hooks
  in one synchronous loop, so the same throw during a route-hook finalization
  would also skip later hooks; that path was read from the router source, not
  exercised. The collector now selects the final candidate with a backward loop,
  and the same copy passed every case.

## Independent boundary review

Claude Opus 5.5 reviewed the cache classifications, document boundaries, final
observer drain, incomplete phase behavior and receiver. Its initial review of
the repaired collector identified a history traversal through a service worker
as a case needing real browser evidence. The targeted Chrome test reused the
cached marker and classified that navigation as unknown. The follow-up uses the
current Nuxt route at setup to exclude an article already left by a redirect
and records ambiguous iOS brand tokens in the coarse other browser group.

## Automated checks

- `pnpm web -- typecheck` and `pnpm api -- typecheck` passed.
- Web Vitest passed 46 tests across `shareCacheIsolation.spec.ts`,
  `discoveryCache.spec.ts` and `articleRum.spec.ts`. Cases include missing browser
  labels and image timings, ambiguous same-URL resource entries, rejected entries,
  absent Ray, cache isolation, and final LCP selection without `findLast`.
- API Vitest passed 97 tests across `layerArchitecture.test.ts`,
  `articleRum.test.ts` and `edge.test.ts`. Cases include Edge routing without
  credentials or Core, allowlisted logs, and invalid origins and payloads.
- `node --test tooling/article-cache-rum-report.test.mjs` passed 2 tests covering
  averages, percentiles, slow rates, phase completeness, sampling weights and
  matched strata.
- Targeted Web and API ESLint passed with zero errors. Web retains one pre-existing
  explicit-any warning in the share-cache test adapter.
- `openspec validate --all --strict` passed 227 items.
