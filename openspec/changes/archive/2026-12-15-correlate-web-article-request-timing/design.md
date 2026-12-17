# Design

## Context

An anonymous article document can return cached HTML after a metadata validation call, or render on the Web server. The render path uses Nuxt `useRequestFetch()` to call the local `/api/content/[uuid]` handler, which calls the same named Edge `ContentEntry`. In the running Pages build, the nested SSR fetch retained the original Cloudflare Request but did not retain a custom top-level H3 context property. Associate the timing state with the original request object in a WeakMap so both events can read it without copying client headers.

The latest production investigation matched the public response Ray ID to the HTTP requests dataset and to CDN traces. The trace for each sampled slow request stopped at `origin_fetch`. Edge and Core application logs existed, but the document Ray ID was absent. The current `core-fetch` timer starts in Edge just before awaiting the Core service binding and ends in the response summary after the response or rejection. It includes Core-side dispatch or first-use work, Core handling and the service-binding return. Edge's own pre-handler wait, browser network, Web response handling, and Web's cached HTML or R2 body reads are outside that interval. The 4.033 s Edge log and 1.132 s Core log in the investigation were independent observations.

## Goals / Non-Goals

- Join a public document request and its metadata logs by the originating Cloudflare Ray. A matched sample should identify which Web phases ran and which Core phases are recorded.
- Use one Web summary per correlated document with the existing server logs. Keep request handling, response headers, cache checks, and the present backend timing scopes under their current contracts.

## Decisions

### Keep the document correlation in server request context

Initialize a per-document record from the platform's original Cloudflare request in Nitro's request hook for `GET` requests matching the existing `/b/<id>` document route. Take `CF-Ray` from that request, validate the hex ID (8–32 digits) and optional three-letter colo suffix once, and keep the full value for the logs. A missing or malformed Ray leaves the document uncorrelated. A public `x-slax-ray-id` request header has no effect on the value. Both Web paths resolve the record through the original Cloudflare Request. Weak keys keep the state request-scoped without a timer or cleanup hook.

The cache validator and SSR metadata loader each build the existing internal service request with the Ray as `x-slax-ray-id`. Only requests carrying the server-established document context add this header. For the named metadata binding, retain the supplied internal Ray when a separate `CF-Ray` is also present, falling back to that platform header for callers that have no internal value. That aligns Core forwarding with the precedence already used in Edge's timing logger. The public API ingress continues to strip caller-supplied internal headers.

### Measure the branch that actually served the document

Emit one `content.timing` event before Nitro handles the normal document response. The request hook and response hook own document timing. The two existing Web paths contribute observations to the same request-local record, including through the nested SSR event. No application-level sampling or logging configuration is needed for this proposal. The eligibility rule is a valid Ray on a real article document, and preexisting platform sampling still applies.

| Field | Meaning |
| --- | --- |
| `scope`, `phase`, `ray_id`, `status_code` | Fixed `web` and `response` labels, original Ray, and the handled document status. |
| `cache_path` | `hit`, `miss`, `rejected` or `bypass`. A rejected candidate can still render. A credentialed request or unavailable cache follows the existing bypass path. |
| `total_ms` | Web request hook through the normal document response hook. It measures the Web processing boundary. Client TTFB and native origin span duration include other work. |
| `phases_ms` | Existing timing boundaries for `cache-match`, `cache-validation`, `cache-body`, `backend-fetch`, `r2-get` and `r2-body`, where exercised. Values are rounded elapsed milliseconds. |

`cache-validation` includes the binding response, metadata decoding and revision check. `backend-fetch` is the render path's wait for the metadata binding to return, before the separate JSON/body work. Include reached async phases when an operation rejects and a document response is normally handled. Omit unentered phases. Abrupt cancellation or an error before the normal response hook can leave the Web summary unavailable. Each log is constructed from the listed constants and numbers. Article identifiers, URL/query, R2 key, headers as a map, cookies, authentication material, user/device identifiers, content and error messages are excluded. Mobile/country information comes from independently queried Cloudflare data.

A cache candidate can fail validation after fetching metadata and trigger a second metadata call through SSR. Both calls use the same document Ray. A candidate without a stored revision is rejected before its validation fetch, so that path has only the render attempt. The Web event shows `rejected` and the timings for the phases that ran. No new subrequest ID is proposed. Keep both backend attempts and report them at document level unless recorded evidence establishes a unique pairing. A missing or ambiguous row is a verification gap.

### File changes

| File | Planned change |
| --- | --- |
| `apps/web/server/plugins/article-request-timing.ts` (new) | Initialize eligible document timing in the request hook and emit the single structured event from the document's `beforeResponse` hook. |
| `apps/web/server/utils/articleRequestTiming.ts` (new) | Define the request-local record, Ray reader, internal header key and bounded phase/summary shape shared by both paths and the plugin. |
| `apps/web/server/middleware/share-cache.ts` | Record the existing cache decision and measured cache match, validation and body-read stages. Pass the document Ray to the validator. |
| `apps/web/server/utils/shareCache.ts` | Add the internal Ray header to the existing cache-validation fetch. |
| `apps/web/server/utils/loadContent.ts` | Reuse SSR request context for the Ray and for metadata/R2 timings in the server render path. |
| `apps/api/src/entry/edge/contentEntry.ts` | Keep the document Ray when both the internal and platform headers exist on the named metadata binding. Core already reads the forwarded field. |
| `apps/web/tests/unit/server/contentSession.spec.ts`, `apps/web/tests/unit/server/shareCacheIsolation.spec.ts`, `apps/web/tests/unit/utils/shareCache.spec.ts` | Extend the existing boundary coverage for propagation, the two paths, and the existing auth/cache behavior. |
| `apps/api/test/entry/contentEntry.test.ts` | Verify the logged and forwarded Ray stays equal when both headers exist, including the existing fallback case. |

## Verification

### Before task PR delivery

Exercise the actual `/b/<id>` server route in a running Web build and exercise the named Edge/Core bindings in workerd or a configured test environment. Use one anonymous miss, one anonymous accepted cache hit, one rejected cache candidate followed by SSR, and one credentialed request. Check the reached phases, one Web summary, exact document Ray propagation for both calls, existing response/cache behavior, and the absence of the new summary on a direct `/api/content/<id>` call. Exercise a missing Ray, a public spoofed internal header, an alternate binding Ray and a denied metadata request. Production-mode HTTP output retains its existing timing-header policy. Run the focused tests and affected Web/API checks. Record running evidence and any limits in `validation.md`.

### After authorized production rollout

1. Confirm the production Web and Edge release versions. Use a normal anonymous GET on a known public article, with the original URL and no cache-buster, debug header, authentication, or purge. Record UTC time, status, client TTFB, `CF-Ray` and `x-bcache`. Capture an ordinary render request after a natural expiry and a subsequent accepted cache hit, verifying each path from the resulting Web record.
2. In Cloudflare Logs, find the document in **HTTP requests** using `rayName` (hex portion), host `r.slax.com`, GET, public path, UTC time and status. Use the row with an upstream response when duplicate rows share a Ray. Record `originResponseDurationMs` if available. When a native trace is retained, inspect the origin span using that same Ray. Keep any colo suffix differences visible and compare the hex key.
3. In **Workers** logs, query `content.timing` and `ray_id` (full value recorded by Web) for the production Web, `slax-read-backend` and `reader-core` services. For each single-attempt control, require one Web response row, one Edge entry/response pair and one Core entry/response pair. Check statuses and phase coverage. Restrict the join to the production services and narrow UTC interval. A Ray can recur, so an ambiguous candidate is excluded from exact attribution.
4. Repeat the join for at least one naturally slow production article document, preferring the known mobile hotspots or a real mobile browser. For this acceptance check, slow means client document TTFB ≥1,500 ms or an HTTP/trace origin wait ≥1,500 ms. Real-user aggregate LCP is supporting context. A slow result passes when the document is uniquely joined at all three application scopes and the observed Web phases, Edge `core-fetch`, and Core total and relevant business phases can be read together. A fallback with ambiguous attempts can illustrate the document path but does not count as the single-attempt proof.
5. Save a sanitized evidence table in `validation.md` with the two controls and one slow Ray, deployed versions, time, cache path, the allowed durations and status. If no qualifying slow request is observed or an expected row is unavailable, keep production acceptance open and record what is missing. Keep the pre-merge running verification distinct from this post-rollout check.

## Risks / Trade-offs

- Cloudflare can redact or sample logs and Ray IDs are not guaranteed globally unique. Join with the HTTP route, UTC interval and service scope. Retain observations when the join is incomplete and avoid a per-stage conclusion for that visit.
- Timers from the Web, Edge and Core are nested and measured within their own runtimes. Compare durations and leave an unexplained residual when appropriate. Cross-worker timestamps and module counters cannot establish queue delay or cold-start frequency.
- Keep the existing release and rollback mechanism. If the new logs are missing, too noisy or miscorrelated, stop the verification and correct or roll back the bounded diagnostics using the normal release process.

Sources: [Cloudflare Ray IDs](https://developers.cloudflare.com/fundamentals/reference/cloudflare-ray-id/) · [Cloudflare Workers runtime timing](https://developers.cloudflare.com/workers/runtime-apis/performance/) · [Cloudflare HTTP request fields](https://developers.cloudflare.com/logs/logpush/logpush-job/datasets/account/http_requests/)
