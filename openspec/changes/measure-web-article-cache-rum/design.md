# Design

## Current evidence

On the current production Web build a public document returned HTTP 200 with `x-bcache: hit` and `CF-Cache-Status: DYNAMIC`. These represent different caches. The ordinary browser navigation API cannot read arbitrary document response headers. Cloudflare Web Analytics provides browser measurements but does not expose the Slax cache decision or a shared document identifier for this join. Pages real-time timing logs contain `cache_path` and document Ray, but are not historical RUM storage. A beacon's delivery request has its own network identity. Time, article path and device matching would misclassify concurrent requests.

The December 29 controlled Hong Kong data supplies a provisional mechanism check. Each of the following pairs shares an exact article, theme and consecutive store/hit observation. All 47 pairs retained the same final LCP element tag. These data exercise production code but are generated measurements.

| Native profile, average ms | HTML hit, 47 | HTML miss/store, 47 |
| --- | ---: | ---: |
| Document TTFB | 421.2 | 653.5 |
| Resource discovery delay | 5.9 | 5.9 |
| Resource load duration | 74.7 | 76.4 |
| Element render delay | 210.1 | 216.2 |
| Total LCP | 712.0 | 951.9 |
| LCP above 2,500 ms | 0/47 | 0/47 |

A separate weak-network and 4× CPU-throttled group was all HTML hits and had 27/32 observations above 2,500 ms. Its mean phases were 401.5 ms TTFB, 36.9 ms discovery, 1,252.1 ms load and 1,123.4 ms render. There is no comparable constrained miss group. The controlled pairs support document latency as the mechanism behind their hit/miss difference. The production opportunity ranking requires the new event.

## Read the cache result from the same navigation

Append one application cache token to the final Web article document's `Server-Timing`, for example `slax-article-cache;desc="hit"`. Write the token after the cache decision at the response boundary. Derive it from the path that actually served the current document even when the platform Ray is absent. It does not include durations, identifiers or permission data. Preserve the existing response and cache headers. Do not store the token on the reusable Cache API response. Preserve the existing production ban on granular response timings.

A fresh navigation reads the marker through `PerformanceNavigationTiming.serverTiming`. Same-origin document timing avoids opening cross-origin timing access or fetching the article a second time. The contract maps an absent cache entry to miss, an invalid cached entry to rejected, and an intentional bypass to bypass. A missing or ambiguous marker maps to unknown. Detect browser reuse and HTTP-cache revalidation where supported and exclude them from the network cache comparison. Do not assume a service worker interception alone means a cached response. Keep internal correlation IDs out of the browser and avoid changes to Cloudflare's beacon.

## Collect a bounded first-party record

Register a client-only buffered LCP observer early enough to preserve initial entries without blocking render. Use the browser's buffered Largest Contentful Paint observer and drain its queued entries at the measurement boundary. Attribute an image phase breakdown only when one matching Resource Timing entry completed in time for the winning paint. Use Navigation Timing for TTFB and the standard LCP subparts: TTFB, resource discovery delay, resource load duration and element render delay. Text with no dedicated LCP resource records zero resource phases. Missing image resource timings mark the breakdown incomplete. Finalize once, including first interaction or page hide as appropriate, before a soft navigation can change attribution. Ignore foreground restores as new document views. Exercise browsers that start hidden and documents that never paint an eligible LCP.

Use one small, versioned, best-effort record per eligible navigation with no client-side sampling for this measurement. Suggested fields are cache state, measurement completeness, TTFB/LCP/subparts in integer milliseconds, coarse candidate and device class, and build. A finite optional public canary cohort can be selected from an explicit allowlist. Other articles use a coarse class. Region and browser dimensions, when available, are stored as coarse categories without raw UA or address. Omit the original URL, signed images, text, application identity and the navigation's Ray. The recorded status describes the browser's observation and grants no privilege.

Use a narrowly scoped intake on the existing API Edge Worker with `fetch` and `keepalive`, omitted credentials and no referrer. Enforce the small schema and input limits before logging. Existing `POST /events` assigns a device identity and may include a user identity, so this measurement uses a separate record and leaves that contract alone. Use the Worker's existing queryable structured logging for initial capture. Verify effective ingestion and sampling for both cache groups. Compare the count of received observations with an independent same-scope aggregate as a coverage check. Missing JavaScript, blocked delivery and unsupported measurements prevent exact all-visit coverage. Save aggregate snapshots before log retention expires. No new vendor or browser storage is required.

## Compare where the slow loads are

Report raw per-group counts and mean/P75/P90 for TTFB and LCP, plus counts over 2,500 ms and 4,000 ms. Also report each group's share of the total measured slow population to show where an improvement reaches the most loads. For the complete rows, compute mean subparts and shares from the sum of each stage divided by the sum of LCP on those same rows. Repeat the phase view for slow rows. Show denominators, sample weighting, unknown status and missing-phase rates separately.

Compare the same build and supported dimensions where possible. Use the frozen public canaries, device, browser and coarse region that have overlap. Do not interpret group composition as a causal effect. If misses carry a large portion of slow loads and TTFB dominates, focus on miss response time and cache coverage. If hits supply most slow loads and wait for the first byte, use the existing same-Ray server diagnostics to inspect validation with targeted probes. If the latter phases dominate, separate text rendering from image discovery and resource wait for the winning candidate. Release and measure the instrumentation before changing any of those paths.

## Rollout and rollback

Verify the compatible ingestion first and open the measurement window after both the API and Web builds are deployed. Their deploy pipelines can run independently because clients deliver events best-effort. Verify one cold/store followed by a hit and a refused or bypassed case in a running environment. Check the receiver using only dedicated test observations. Retain measured product baselines with and without collection so telemetry cannot mask a change in LCP. Roll back collection independently of caching. Publish a provisional production readout with coverage and sparse groups, then reassess over seven full post-rollout days where the configured retention and aggregate capture support it.
