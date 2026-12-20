# Diagnose public article LCP after the KaTeX change

## Why

From December 7 to 14, 2026, 440 of 660 public article visits met the LCP target and mobile Good was 61%. [PR #846](https://github.com/slax-lab/slax-reader/pull/846) removed 8,382 gzip bytes from a plain article in a local comparison, but the field impact is unknown and the current image cache header cannot distinguish three delivery paths.

## What Changes

- Establish a baseline with #846 present. Compare the timing of the actual LCP element with client startup on mobile, trace slow images and correlate natural mobile document requests with existing server logs. Run these investigations in parallel.
- Add one server-side timing summary for a slow, successful ordinary image request that reaches the proxy handler. Identify the serving path and time only the operations already performed. Keep response headers, bytes, cache policy and access checks unchanged.
- Use the [decision table](design.md#follow-up-decisions) to select individual follow-up changes. Record inconclusive results explicitly. The delivery of this change is a diagnosis and a tested diagnostic, with no claim of improved field performance.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `image-proxy-reuse` adds a bounded diagnostic that distinguishes edge cache reuse, R2 reuse and fetching the upstream image.

## Impact

- The only proposed runtime edit is in the API image proxy and its tests. The proxy serves multiple clients, so the diagnostic cannot infer that a request is an article's LCP image.
- Browser traces and existing document timing require no Web, Edge metadata or Core changes. This proposal does not change processing order, eager loading, streaming, image transformation, authorization or cache lifetimes.
- No new service, dependency, persistent store or public API field is proposed. Each subsequent behavior change needs its own evidence, proposal and review.
