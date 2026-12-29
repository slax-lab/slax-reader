# Measure Web article LCP by HTML cache status

## Why

The change requester wants to know how many slow production article navigations occur after an HTML cache hit and which LCP phases dominate on each delivery path. The production Web Analytics data has the browser timings, while Pages has the application cache result. There is no reliable per-navigation field shared by the two historical datasets.

## What Changes

- Capture the application HTML-cache result together with browser TTFB, final LCP and available LCP subparts on the same eligible article navigation.
- Distinguish actual cache hits and misses from rejected entries, bypassed cache checks and unknown states. Separate browser restores and unsupported or incomplete measurements from comparable network navigations.
- Add a bounded, credential-free first-party performance event and a reproducible production cohort report. Include per-cohort timings, non-Good and Poor rates, contribution to all measured slow loads, and measurement coverage.
- Keep access, cache policy and article presentation unchanged. The Web document exposes only a fixed cache-result enum to its own browser. Detailed server timing and document correlation IDs remain private.

## Capabilities

### New Capabilities

- `web-article-cache-rum` covers same-navigation browser measurements, bounded ingestion and cache-cohort reporting.

### Modified Capabilities

- `content-request-diagnostics` permits an enum-only marker on successful Web article documents, while preserving the prohibition on granular public stages and internal correlation.

## Impact

Web document response and client measurement, one scoped first-party ingestion path, and operational analysis. The existing analytics and public article metadata API contracts are unaffected.

## Non-goals

Historical reconstruction from time and URL, traffic-wide claims for unmeasurable visits, cache policy changes, and changes to public reading UI.
