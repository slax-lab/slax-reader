# Phase one verification

## Comparable inputs

The change requester approved the first-stage diagnosis on December 16, 2026. This stage covers the browser timeline, proxy instrumentation and a bounded document capture. Field LCP improvement remains **unverified**. No optimization, rollout or cache invalidation is part of this stage.

- Lab source was dev `b7c7ccf7a`, containing #846. The reader fixtures are short text `db497a79`, high-traffic text `e55a0121`, podcast `ea02a6ad` and image article `cff5bb50`. The lab target is a cold browser at 390 × 844, 4× CPU slowdown, 150 ms latency and 200/90 KB/s down/up. Keep cold and warmed HTML separate.
- Production Pages and main pointed to `d302e4173` (#821) during the probes. They predate #846 and this diagnostic. The production image and document controls below used anonymous requests and report their own cache states. They are separate from the December 7–14 field baseline (440/660 Good, mobile Good 61%).
- All times below are Asia/Shanghai on December 16 unless stated otherwise. Browser times are milliseconds since navigation start or explicitly labeled intervals. Samples from individual probes do not estimate traffic shares.

## A. Reader timeline

**Verified in the lab.** Local workerd served a production-profile reader with local timing marks, real SSR, the HTML cache and isolated R2. The metadata service and article bodies were reconstructed from public visitor responses. Original stored objects, authenticated services and visit analytics were unavailable. A second loopback origin served the retrieved image bytes to separate image connections from scripts. The initial same-origin HTTP/1.1 experiment showed extra queueing, so the table uses the separate origin only.

Chrome 158 ran the settings above with DPR 2 and service workers blocked. The observer followed every LCP candidate until 1.2 seconds after the pipeline settled. CSS is the end of the last blocking stylesheet. Layout sums main-thread layout work before LCP. There is one observation per cache state per fixture, sufficient for ordering in these runs and insufficient for P75 or production attribution.

| Fixture | Cache | TTFB | HTML end | CSS | FCP | All LCP candidates | Layout | Nuxt before mount | Article mounted | handleHTML start–finish |
| --- | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| image | store | 190 | 379 | 822 | 1260 | BLOCKQUOTE 1260 → IMG 2040 | 420.3 | 4698 | 4890 | 4975–4993 |
| image | hit | 158 | 348 | 805 | 1396 | BLOCKQUOTE 1396 → IMG 1892 | 259.3 | 4700 | 4923 | 5033–5052 |
| podcast | store | 261 | 1332 | 1109 | 1336 | H1 1336 → P 1708 | 324.0 | 4706 | 4954 | 5080–5159 |
| podcast | hit | 163 | 1600 | 904 | 1124 | H1 1124 → P 1384 | 238.0 | 4634 | 4906 | 5018–5075 |
| short | store | 169 | 261 | 829 | 1240 | H1 1240 | 194.0 | 4414 | 4627 | 4735–4757 |
| short | hit | 158 | 246 | 719 | 988 | H1 988 | 148.1 | 4318 | 4534 | 4637–4655 |
| traffic | store | 207 | 352 | 853 | 1456 | P 1456 | 255.7 | 4529 | 4785 | 4892–4927 |
| traffic | hit | 159 | 308 | 734 | 1152 | P 1152 | 191.8 | 4352 | 4519 | 4586–4605 |

The image request started at 251 / 226 ms, sent at 266 / 246, received headers at 416 / 396 and finished at 1916 / 1863 (store / hit). The 76,836-byte image painted 124 / 29 ms later. The last observed decode lasted 2.1 / 1.7 ms, with no per-image attribution assumed. All eight runs loaded 13 blocking stylesheets. On the short and high-traffic text fixtures, paint followed the last blocking CSS by 269–603 ms and the initial layout tasks lasted 148–256 ms. Podcast layout occurred in two substantial passes, 127 + 195 and 127 + 110 ms. The traces do not identify a specific CSS rule as the cause.

**Decision.** In all eight traces the final LCP preceded Nuxt mount and the first of the 19 processors. The shortest gap to handleHTML was 2,935 ms. The entire pipeline ran for 18–79 ms. No optional processor qualified for a deferral experiment. Leave the pipeline and mark readiness unchanged. A subsequent experiment should isolate render-blocking CSS and the initial layout on the same candidate, recording long text and fixed image dimensions as controls.

**Sensitivity check.** Repeating the same eight cases with download throughput raised from 200 to 2,000 KB/s gave the same final element on each fixture. All eight hydrated without observed browser errors. The final candidate still preceded Nuxt before-mount, with handleHTML beginning at least 1,351 ms after LCP. The comparison checks ordering only. Host load varied, so it does not measure a speedup.

Chrome also passed 18 article-loading fixtures and retained the reflow anchor with zero displacement over 45 frames for a 772 to 672 px resize. These mechanism checks used synthetic pages. No reader behavior was modified. This stage did not exercise real account comments, authenticated highlights, live podcast controls or all remaining interaction flows.

## B. Production image controls

**Verified for the selected probes.** Chrome 158 from HKG used fresh mobile-emulated contexts at 390 × 844 and DPR 2 with service workers blocked, no synthetic bandwidth or CPU throttle, and a probe UA suffix. A buffered LCP observer recorded candidates through four seconds after load. Chrome Network events matched the selected image by resolved URL. No signed URL was saved in the report. The two rounds ran at 21:21–21:23, overlapping a local Web build. Round one recorded only the outer DYNAMIC response, leaving the HTML cache unknown. All four documents were validated visitor HTML hits in round two.

Each pair below gives rounds one and two. Discovery is the request event relative to document response start. Wait runs from request send end to response headers, transfer from headers to network completion. The final column measures completion to paint only when that image won LCP. Browser queueing and connection setup are separate from wait.

| Article | Final LCP and time | Selected bytes | Discovery | Wait | Transfer | Completion to paint |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `d12e0a26` | IMG 1500 / 10312 | 85,047 | 15 / 23 | 97 / 283 | 127 / 197 | 425 / 1842 |
| `3bc84c05` | IMG 1636 / 6180 | 86,178 | 17 / 29 | 117 / 124 | 69 / 97 | 127 / 3735 |
| `9e57e546` | IMG 1804 / 1576 | 33,510 | 11 / 11 | 93 / 58 | 100 / 6 | 73 / 328 |
| Softmax `d15746b5` | SECTION 5044 / 1628 | 520,675 (opening GIF) | 312 / 16 | 591 / 68 | 320 / 118 | Different candidate |

All four selected images were parser-initiated, eager and high priority. They returned 200 over HTTP/2 with no redirects, no browser disk hits and `HIT-SLAX-CACHE: 1`. Neither that header nor the browser's wait identifies the proxy supplier. In round two the first image took 2,751 ms between the request event and the end of sending, followed by 283 ms waiting for headers. The second image had already completed at 2,445 ms before its 6,180 ms paint. Local contention limits attribution. None of these results establishes a server-side delay of several seconds. The later lazy images on Softmax did not win either observation.

### Follow-up without the concurrent Web build

A third round at 21:32 used the same browser controls and recorded the connection stages. All four documents were visitor stores. The images used fresh HTTP/2 connections, no redirects and the same selected bytes as above. DNS and connection durations are parts of the interval before sending completed. TLS is already inside the connection duration.

| Article | Document TTFB | Discovery | Before send end | DNS | Connect (TLS inside) | Wait | Transfer | Final LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `d12e0a26` | 1290 | 21 | 779 | 141 | 610 (459) | 104 | 36 | IMG 2248 |
| `3bc84c05` | 790 | 14 | 495 | 233 | 242 (212) | 130 | 49 | IMG 1520 |
| `9e57e546` | 1653 | 12 | 199 | 53 | 134 (117) | 128 | 7 | IMG 2040 |
| Softmax | 1102 | 11 | 102 | 45 | 47 (46) | 65 | 185 | SECTION 1520 |

**Decision.** All three winning images were discovered within 21 ms of the document's first byte. In this round most of their pre-send time was DNS and connection setup. The 104–130 ms response waits are measured from the browser, not handler timings. Keep the loading policy unchanged. For a follow-up, compare fresh and reused connections to the actual image origin across regions and check whether an earlier connection would have time to help before a parser request. Avoid inferring a need for streaming, smaller variants or a new connection hint from this single round.

## B. Proxy mechanism

- Before implementation, the focused proxy suite had four failures because expected timing events were absent and 76 tests passed. After instrumentation all 80 passed. Two subsequent cases checked that video responses from Cache API and R2 emit no image event, bringing the final handler count to 82. The clock-controlled cases included 499.9 vs 500 ms, unavailable Cache API, nested signed URLs, invalid or absent platform Ray, RSS, Range, non-GET, non-image and failure paths. The record contains only the image Ray, serving path and elapsed times under a fixed event name.
- In local workerd with real isolated Cache API and R2, the first synthetic image response came from the upstream fixture (621 ms total, 105 ms to response and 452 ms reading the body). After clearing that test cache entry, R2 supplied the second response (558 ms). The warmed cache supplied the third (554 ms). The test deliberately delayed the corresponding operations. All three returned the same bytes with bodyUsed false on return, one upstream call, two R2 lookups and one event per request in the same order as their fixture Rays.
- **Verified locally via HTTP.** An independent Chrome session opened a loopback workerd page containing a signed PNG. The fixture supplied synthetic platform Rays and added a 580 ms delay to the local R2 binding. The browser decoded the same 68-byte PNG twice in separate contexts. The first response took 622 ms with one matching event (608 ms total, 19 ms cache match, 586 ms R2). The second took 3 ms with no event. There was one R2 read across both and a bad signature returned 403. The two successful responses retained identical public cache headers and exposed no Server-Timing.
- **Unverified on deployed traffic.** No deployed preview contains this branch. Before wider rollout, correlate controlled slow image responses to their own Rays in staging, compare status, headers, bytes and cache reuse against the baseline, and report the event count per eligible request and total log volume over a fixed window. Check omissions separately. Slow-only events cannot yield a cache hit ratio. Revert only the timing instrumentation if delivery changes, private fields appear or event cost is unacceptable.

## C. Document timing

**Controlled correlation verified.** At 21:23, controlled anonymous mobile-UA probes opened the production podcast and Mole twice each from HKG. The same document Ray linked each request across the HTTP, Pages, Edge and Core records. The probe measured time to response headers on the client. HTTP origin time and application durations have different boundaries.

| Path and sample | Client headers | HTTP origin | Pages | Match | Metadata or validation | R2 get / body | Cached body | Edge core-fetch | Core |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Podcast hit (sample 1) | 2694 | 1335 | 550 | 40 | 508 | — | 2 | 492 | 353 |
| Podcast hit (sample 2) | 1058 | 869 | 479 | 24 | 454 | — | 1 | 441 | 330 |
| Mole miss, store (sample 3) | 2342 | 967 | 729 | 12 | 567 | 146 / 0 | — | 567 | 369 |
| Mole validated hit (sample 4) | 1083 | 353 | 324 | 9 | 315 | — | 0 | 307 | 215 |

Validation occupied 92–97% of Pages time across the three hits. The two podcast probes had a 466 ms difference in origin duration and a 71 ms difference in Pages time. On Mole, validation occupied 315 of 324 ms on the hit. On the miss, metadata and R2 accounted for 713 of 729 ms. The metadata call already includes the Edge and Core work. On Mole, HTTP origin exceeded Pages by 238 and 29 ms respectively. A single pair cannot identify the prevalent cause of slow mobile requests or assign the time outside those boundaries to a specific network or platform component.

**Natural mobile comparison inconclusive.** Production Cloudflare HTTP, Pages and Workers logs were checked over 21:22:42–21:24:00 and 21:25:45–21:31:43, excluding the end timestamps. There were nine distinct mobile GET Rays for successful article documents with positive HTTP origin time and an empty verified-bot category. All eight in the first interval were known probes. The second interval yielded one other Ray, fully joined (one of one, zero unmatched). Bot categorization cannot establish a human visit. There was no paired browser TTFB, so the diagnostic selector used HTTP origin time ≥1,500 ms. No in-window natural request met that selector and no natural warm hit was observed.

The ICN miss at 21:25:48 had 1,096 ms HTTP origin and 660 ms Pages, including 10 ms cache match, 431 ms metadata and 217 / 0 ms R2 get / body. Edge core-fetch took 368 ms including 234 ms Core. The 436 ms boundary difference remains unattributed. A GRU request at 21:07:04 had 1,789 ms origin, 662 ms Edge and 250 ms Core, outside the window with no Pages summary. It cannot be classified as a hit or miss.

**Decision.** On the three controlled hits, the differences between validation and nested Edge core-fetch were only 16, 13 and 8 ms, including parsing and transport. Inspect metadata retrieval and the existing access and presentation stages first. Preserve fresh role, revision, revocation and privacy checks. Repeat at higher traffic with complete hit and miss records before changing the cache, storage or metadata path. Check how to retain existing Pages summaries when a slow Ray falls outside live capture. Do not infer a user delay from a platform timing gap.

## Checks and review

- Installed dependencies with `pnpm install --frozen-lockfile`. Generated local Prisma clients with `pnpm api -- gen:model` and placeholder loopback DSNs. No database or migration was used.
- `pnpm api -- test test/handler/http/imageProxy.test.ts test/handler/http/imageProxy.runtime.test.ts test/script/layerArchitecture.test.ts test/utils/publicFetch.test.ts test/utils/contentTiming.test.ts test/utils/imageProxyReuse.test.ts` passed 196 tests across six suites. This includes the 82 handler tests, the workerd test and 45 architecture checks.
- `pnpm api -- typecheck`, `pnpm --dir apps/api exec eslint src/handler/http/imageProxy.ts`, `git diff --check` and `pnpm exec openspec validate --all --strict` passed (196 OpenSpec items). API ESLint excludes tests. A separate whole-file Prettier check flagged both test files. Comparing the formatter diffs against the base revision showed identical additions and removals, so the existing formatting was left untouched.

### Local review and release criteria

- **Bugs.** The measurement surrounds existing awaits. Response construction, stream ownership, early error returns, cache keys and background writes retain their original control flow. The handler applies the eligibility check to the actual returned status and MIME. Clock-controlled tests separate pre-rounding thresholds from logged integer values.
- **Security.** The new event uses a format-checked image platform Ray and fixed source/phase names. It never serializes request objects, signed sources, identity, article content or errors. A pre-existing non-RSS upstream failure log includes the source URL. It remains outside this diagnostic and must not be used as the new event's data source.
- **Compliance.** The change targets `diagnose-public-article-lcp`. The only runtime diff is server-side timing. Reader traces, document capture and independent image probes did not modify deployed code, cache policy or UI. Production event coverage and any field improvement require a later release.
- **Post-release.** Record the deployed build and HTML cache convergence first. Measure seven full days without bots, retaining all and mobile article slices. Sum Good and total counts within each frozen family, with at least 200 per family and 100 each for the original podcast and Mole. Require at least 70% for each family in raw and matched device, browser and region mixes, and for each primary page. Extend undersampled windows. Report INP, CLS and functional regressions alongside the rates. Never add independent P75 values or use the slow-only event count as a denominator.

## December 20 follow-up — document and image waits

Times are Asia/Shanghai on December 20, 2026 unless marked otherwise. Durations are in milliseconds. On deployed Workers, [`performance.now()` advances after I/O](https://developers.cloudflare.com/workers/runtime-apis/performance/). Treat these intervals as measurements across I/O boundaries. They cannot resolve precise CPU time. No deployment, cache purge or change to production configuration was made.

### Document timing — partial

Production Pages showed `7a80c2d` (#890). In Cloudflare Observability → Logs → HTTP requests, use the following selector. Count distinct Rays. Join the HTTP Ray to the prefix of the document `ray_id` in Pages and Workers `content.timing` events. Check both scope and the instance/request-number pair for each Worker entry and response. Report only times and regions. A blank verified-bot category cannot establish a human visit. The HTTP dataset may be sampled or delayed.

```text
clientRequestHTTPHost = "r.slax.com" AND startsWith(clientRequestPath, "/b/") AND clientRequestHTTPMethodName = "GET" AND edgeResponseStatus = 200 AND originResponseDurationMs > 0 AND (clientDeviceType = "mobile" OR clientDeviceType = "Mobile") AND verifiedBotCategory = "" AND rayName != ""
```

**Historical sample.** At approximately 12:53, the preceding 24 hours with `originResponseDurationMs >= 1500` returned five distinct mobile documents outside known probe runs. Two lower-duration controls came from the period after the earlier probes and before live capture. All seven matched both Workers (HTTP 200, one entry and response per service). All seven lack a historical Pages summary. They cannot be assigned to hit, miss/store, rejected or bypass. The region is the document Ray suffix. Browser TTFB and LCP were unavailable.

| Local time | Region | HTTP origin | Edge core-fetch | Core total |
| --- | --- | ---: | ---: | ---: |
| Dec 19 16:17:32 | LAX | 1743 | 401 | 172 |
| 00:00:52 | EZE | 2037 | 615 | 225 |
| 00:55:32 | MCT | 1982 | 301 | 183 |
| 03:59:51 | BOG | 1550 | 427 | 116 |
| 10:59:54 | LAX | 1829 | 373 | 158 |
| 12:08:10 | SJC | 633 | 366 | 135 |
| 12:28:25 | SJC | 588 | 350 | 141 |

**Live capture.** The production Pages Functions stream ran from approximately 12:46:30 to 12:56:29 and was paused and closed. The last HTTP recheck at 12:56:48 showed six qualifying documents during this window. All six were controlled anonymous mobile-UA GETs. All matched Pages, Edge and Core with status 200. No eligible non-probe Ray was visible in this interval. Natural slow and fast comparisons within each cache state remain unverified. Pages events without a matching mobile HTTP record were excluded because their device classification was unknown.

The HKG probes used separate client opens. A visitor `x-bcache: store` confirmed the miss took the store path. A miss alone does not prove a store. The Softmax hit showed Worker version prefixes `cb448dd0` (Edge) and `07ee8def` (Core). Versions were not individually checked on historical events.

| Time | Fixture / path | Client headers | HTTP origin | Pages | Match | Validation or backend fetch | Cached body | R2 get / body | Edge core-fetch | Core total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 12:47:45 | Podcast hit | 1638 | 880 | 484 | 22 | 462 | 0 | — | 446 | 362 |
| 12:47:49 | Podcast hit | 1295 | 607 | 335 | 21 | 314 | 0 | — | 303 | 212 |
| 12:47:54 | Mole hit | 1354 | 519 | 280 | 21 | 259 | 0 | — | 248 | 157 |
| 12:47:57 | Mole hit | 1192 | 448 | 254 | 15 | 239 | 0 | — | 228 | 145 |
| 12:48:13 | Softmax miss/store | 1455 | 634 | 453 | 4 | 213 | — | 232 / 2 | 190 | 126 |
| 12:48:16 | Softmax hit | 851 | 263 | 231 | 10 | 221 | 0 | — | 216 | 150 |

**Interpretation.** Validation accounted for 92.5–95.7% of Pages time on the five hits. Their nested Edge fetches were within 5–16 ms of validation. On the store, R2 get took 232 ms compared with 213 ms for metadata. The five historical slow requests spent 301–615 ms in Edge core-fetch, including 116–225 ms in Core. The 1,123–1,681 ms difference between HTTP origin and Edge fetch includes other unobserved stages. It cannot be assigned to R2, Pages, network or application work. No natural cache-state comparison, browser linkage or evidence of duplicate reads supports removing checks. Retain the TTL and authorization rules. Repeat live capture during a busier interval and assess retention of existing Pages summaries. If slow validated hits reproduce, split access, revision and presentation timing before considering a change.

### Image diagnostic — verified locally, staging unverified

At the start of the December 20 window, the diagnostic was local to the worktree based on `b7c7ccf7`. No deployed revision inspected contained `image.timing`. The production Workers Logs query `$metadata.message = "image.timing"` returned zero rows in the preceding 24 hours at 12:56. No deployed preview containing this work was identified. Zero visible rows cannot prove the absence of slow requests or establish event coverage. This run did not pair production browser images with proxy phases.

The following checks passed again. The six suites ran 196 tests, including workerd with real isolated R2 and Cache API, a substituted upstream, deliberate delays and synthetic Rays. All three successful slow paths emitted once each in supplier order, with one upstream call and two R2 lookups. The API architecture suite was included. Strict validation passed all 196 items. The earlier independent loopback browser exercise above was not repeated.

```sh
pnpm api -- test test/handler/http/imageProxy.test.ts test/handler/http/imageProxy.runtime.test.ts test/script/layerArchitecture.test.ts test/utils/publicFetch.test.ts test/utils/contentTiming.test.ts test/utils/imageProxyReuse.test.ts
pnpm api -- typecheck
pnpm --dir apps/api exec eslint src/handler/http/imageProxy.ts
git diff --check
pnpm exec openspec validate --all --strict
```

#### Staging procedure before rollout

1. Confirm an authorized isolated staging baseline and candidate containing the diagnostic. Record the deployed revisions, region and a fixed ten-minute window. Use staging-issued signed direct and nested URLs for a small known PNG. Use equivalent fresh fixtures on each build so one test cannot warm the other. A fixture that delays response headers or its body by 650 ms gives a known slow upstream control. Include an ordinary fast fixture. Do not purge shared entries.
2. Send the same signed GET twice per fixture and build, allowing the asynchronous fill to finish. This terminal helper prompts privately and prints only selected response properties, a byte digest and the image Ray for temporary correlation. Keep the URLs, Rays and raw logs out of the report. Compare corresponding first and second responses across builds, including the image bytes, cache and security headers. Check that no public timing header was introduced.

```sh
python3 - <<'PY'
import getpass, hashlib, http.client, time, urllib.parse
u = urllib.parse.urlsplit(getpass.getpass("Signed staging image URL: "))
if u.scheme != "https" or u.path != "/static/image" or not u.hostname:
    raise SystemExit("Expected an HTTPS staging proxy image")
for attempt in range(2):
    c = http.client.HTTPSConnection(u.hostname, u.port, timeout=20)
    c.request("GET", u.path + "?" + u.query)
    r = c.getresponse()
    data = r.read()
    print(attempt + 1, r.status, len(data), hashlib.sha256(data).hexdigest())
    for key in ("CF-Ray", "Content-Type", "Content-Length", "Cache-Control",
                "Content-Security-Policy", "X-Content-Type-Options", "Server-Timing"):
        print(key, r.getheader(key))
    c.close()
    if not attempt:
        time.sleep(3)
PY
```

3. In staging Workers Logs, filter to the candidate service and `$metadata.message = "image.timing"`. Join on the image response Ray. Confirm exactly one event per independently known eligible slow request, no event for known fast or excluded requests, and only the allowed fields. Verify actual reuse with fixture request counts and isolated storage observations. A warmed repeat should avoid upstream. Use a second cold edge with the same stored fixture to exercise R2 where available. Report cache/R2 paths below 500 ms as unobserved in slow logs. Keep the workerd checks for deliberately slow cache and R2 calls.
4. Report total staging requests, known eligible controls, events, duplicates, omissions, sampling and log bytes for the fixed window. Record browser connection, transfer, decode and paint separately for the winning image. Do not infer hit rates from slow events. Withhold rollout on a response difference, extra read, private field, unexplained event count or excessive volume. Revert only the instrumentation if needed.


### Pre-push verification on December 20

The API branch was fast-forwarded to dev `550e73c2f` before submission. The proxy and its two test files were unchanged upstream. The six suites listed above passed again (196 tests), as did API type checking, handler ESLint and strict OpenSpec validation (208 items). The earlier browser timings retain their original build labels. No Web runtime changes are included.

- Bugs. The handler times the existing cache, R2 and upstream calls without changing their order, stream ownership, cache keys or background fills. Slow GET eligibility uses the unrounded elapsed time. Cache and R2 responses retain their streaming boundary.
- Security. The new event includes only a format-checked image Ray, the fixed source and numeric durations. Signed inputs, object keys, body data and errors remain outside the event. No client header or new external operation is added.
- Compliance. The handler owns this transport measurement. It follows existing timing field conventions, introduces no new storage or fetch operation, and leaves the application layer boundaries intact. The diagnostic implements the image-proxy-reuse delta. Live staging coverage and log volume are pending as described above.
