# Design

## Context

Use dev `b7c7ccf7` or a recorded successor containing #846 for the lab baseline. Check the deployed build and the HTML cache independently before attributing field results. The [prior comparison](https://github.com/slax-lab/slax-reader/blob/00f30c1e18aed73977604eb8f868fbced7918cc0/openspec/changes/optimize-public-article-first-paint/validation.md) found a median paired improvement of 209 ms after first byte for the podcast, with four of five pairs faster. The two text controls were inconclusive. The December 7–14 mobile article P75 of 3.28 s predates that change.

## Goals / Non-Goals

Identify the stage delaying a specific paint and decide whether a narrowly scoped follow-up is justified. Keep natural traffic, controlled requests and synthetic fixtures separate. Independent P75 values cannot tell us what share of slow visits stems from the server or browser.

The immediate change covers one API diagnostic and two read-only investigations. No optimization is bundled with the diagnostic. Any later Web change must respect the [existing delivery contract](../../specs/public-article-delivery/spec.md) and sequence its delta with #846's archive if they touch the same capability.

## Decisions

### A. Find what runs before the paint

Use the short text `db497a79`, high-traffic text `e55a0121`, podcast `ea02a6ad` and image article `cff5bb50`. The last image once waited 893 ms after loading before paint. Capture the full LCP candidate sequence, including identity, in mobile Chrome with the same HTML, build and assets. Start with cold browser contexts at 390 × 844, 4× CPU slowdown, 150 ms latency and 200/90 KB/s down/up. Separate warm and cold HTML responses.

Record document TTFB, FCP, final LCP, resource discovery, response wait, download, decode and style/layout work. Compare the main-thread timeline against hydration, the mount callback in `BookmarkArticle.vue` and the next-tick `handleHTML` pipeline in `useArticleSelection.ts`. Use local trace marks only where existing traces cannot resolve a processor. Never count work after the final paint as its cause.

If a task repeatedly blocks the paint, test deferring just that task in a local experiment. Keep the original DOM and mark readiness intact. Compare one warm-up and five alternating pairs per fixture, reporting paired deltas, direction counts, spread and candidate changes. Repeat noisy cases. Reject gains caused by hiding content or switching to a smaller candidate. Check first-click preview, selection, highlights, comments, search, deep links, formulas, podcast seek/resume and layout stability. Include loading and reflow harnesses under `apps/web/tests/fixtures/article-loading/`. Use the real built reader for performance conclusions.

### B. Distinguish image response wait from download

Revisit `d12e0a26`, `3bc84c05` and `9e57e546`. Earlier image loads took 1.73–6.32 s. Subsequent local probes waited only 36–251 ms for headers. Collect Chrome Network timestamps for the selected resource, including priority, initiator, redirects, cache status, response headers, size and completion. Keep `d15746b5` (Softmax) as a separate late-discovery control. Record which image actually won LCP before changing loading policy.

In `apps/api/src/handler/http/imageProxy.ts`, the Cache API, R2 and upstream image paths can all produce the same cache marker. Measure the existing operations in place. Use the image request's validated platform Ray to join a controlled browser response to a proxy event. Document and image Rays are distinct. Missing events cannot prove a hit, a fast response or an origin miss.

| Proposed field | Meaning |
| --- | --- |
| Event, `ray_id`, `source` | Fixed `image.timing` event, platform image Ray and actual supplier `cache`, `r2` or `upstream` |
| `total_ms` | Handler entry through response preparation, excluding client download and asynchronous writes |
| `cache_match_ms`, `r2_get_ms` | Attempted lookups, including misses. Omit skipped operations |
| `upstream_response_ms` | Time awaiting `publicFetch`, including validation and redirects within it |
| `upstream_body_ms` | Existing bounded `readImage` call. No extra read on streaming paths |

Emit once at the successful branch, using the [eligibility rules](specs/image-proxy-reuse/spec.md). Compare unrounded elapsed time against the proposed 500 ms cutoff. It sits above the recent probes and below the earlier 711 ms header wait, although browser and handler clocks measure different intervals. This limits log volume and targets slow responses. It excludes fast controls, failures and slow downloads following fast response preparation. Use controlled client measurements for those cases. Estimate event volume in staging before wider rollout. No new public header, URL logging, cache variation, body buffering or blocking write.

### C. Recover complete mobile document timings

Use existing `articleRequestTiming.ts` and `contentTiming.ts` logs. Open a short Pages capture during mobile traffic, verify visibility with separate controlled cold and warm requests, then correlate natural mobile article requests by the document Ray through HTTP, Pages, Edge and Core. Exclude known bots and separate probes. Prioritize document TTFB ≥1.5 s when available. Label HTTP origin duration separately when that is the only server-side selector.

Collect a complete validated HTML hit and a cold SSR miss as the minimum examples. Keep rejected candidates and bypasses separate, preserving both metadata attempts on rejection. Record region, time, build, status, cache path, match, validation, cached-body read, backend fetch, R2 get/read, Edge fetch and Core elapsed time. Nested durations overlap. Compare boundaries within one request and mark absent phases unknown. Repeat the observation before selecting a fix.

The earlier mobile origin durations of 2,318 and 1,770 ms had incomplete Pages records. The desktop sample spent 788 ms on metadata and 675 ms getting the R2 object. It cannot establish a mobile cause. If capture misses Pages again, investigate retention of the existing summary before proposing more Core instrumentation.

### Follow-up decisions

| Repeated evidence | Candidate for a separate change | Stop condition or constraint |
| --- | --- | --- |
| A processor repeatedly overlaps paint and a paired experiment improves the same candidate | Defer only the measured optional enhancement | If work follows LCP, inspect blocking CSS, decode or layout instead |
| The winning early image is discovered late because of its loading attributes | Adjust the deterministic candidate in `articleImageLoading.ts` | Preserve the [one high / at most two eager policy](../../specs/article-image-loading/spec.md), signed URLs and responsive exclusions |
| Slow upstream responses follow repeated misses | Check signed key reuse and existing cache fills first | Treat a slow body read separately. Any streaming proposal must preserve MIME, size limits, failure behavior and RSS isolation |
| Download dominates after headers | Compare bytes against actual displayed dimensions | Consider a smaller variant only if transfer is reproducibly limiting |
| Warm-hit validation dominates | Profile the revision check in `shareCache.ts` | Keep fresh permission, deletion, revocation, privacy and credential checks |
| Cold SSR storage dominates | Compare `r2-get` and `r2-body` by region in `loadContent.ts` | Retain the trusted key returned by authorized metadata |
| Origin and Pages times differ substantially | Compare same-Ray platform traces and available connection timings | Leave the gap unattributed if the boundaries cannot be reconciled |

## Risks / Trade-offs

- Slow-only logs bias the sample → never infer cache hit rates or population shares from them. Compare per-visit phases only when paired data exists.
- Other releases or audience shifts confound comparisons → record build identity, cache convergence, traffic mix and missing observations.
- Diagnostic overhead or data exposure → check the event allowlist, event count and response parity in workerd and staging. Roll back the diagnostic if these checks fail.

## Migration Plan

Run A and C alongside the API work in B after review. Validate the proxy in workerd and staging, then use the normal release process. Revert the isolated instrumentation commit to roll back. No data migration or cache purge is required. Keep each later optimization independently reversible and compare one change at a time.

Use mobile lab budgets of LCP P75 ≤2.30 s and diagnostic document TTFB P75 ≤1.20 s. After each release converges, evaluate seven complete days on `r.slax.com/b/` excluding bots. Report all and mobile traffic separately. For each frozen podcast and X long-form family, sum Good counts (LCP ≤2.5 s) over total counts. Require at least 200 observations per family and 100 each for podcast `ea02a6ad` and Mole `a3b123af`. Both raw and matched browser/device/region rates must reach 70% for each family, and each primary page must reach 70%. Report INP, CLS and functional regressions. Extend undersampled windows and mark mixed builds or unmatched samples inconclusive.
