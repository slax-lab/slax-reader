# Web article cache and browser performance measurement

## Purpose

Measure how the application HTML cache relates to real-user article LCP and identify which browser phase offers the most valuable improvement in each cache cohort.

## ADDED Requirements

### Requirement: Browser timings and cache result describe one navigation

The system SHALL measure eligible successful Web article document navigations. Each measured navigation SHALL associate its own application HTML-cache result with browser TTFB and its final LCP where available. The cache result SHALL distinguish a served hit, a missing candidate, a rejected candidate, a bypass and an unknown result. A browser restore or soft navigation SHALL NOT reuse a previous document's label. Data unavailable in a browser SHALL remain unavailable.

#### Scenario: Eligible cache hit or miss
- **WHEN** a fresh article document is served from a validated HTML-cache entry or rendered after a cache miss
- **THEN** the resulting browser observation carries that document's hit or miss state alongside its own TTFB and final LCP
- **AND** a subsequent page view reports independently using its own document's outcome

#### Scenario: A rejected candidate or bypass produces an article
- **WHEN** a cache candidate is rejected during validation, or a successful article document is served without consulting the cache
- **THEN** the browser measurement uses the rejected or bypass state respectively

#### Scenario: A navigation lacks an observable cache result
- **WHEN** the document's cache marker is missing or invalid or there is no evidence it came from the current network navigation
- **THEN** the observation cannot be counted as a hit or a miss

#### Scenario: A visitor navigates after the initial article
- **WHEN** the original document is restored from back-forward cache, or an article is opened through client-side navigation without a new document
- **THEN** no second initial-document measurement is attributed to the previous cache result

### Requirement: Only bounded finalized performance data is recorded

The system SHALL attempt best-effort collection once for eligible observations. The event SHALL carry only the documented classifications and bounded timings. It SHALL NOT store credentials, account or device identifiers, private article identifiers, URLs or query strings, response correlation identifiers, DOM text or raw user-agent values. A failed or blocked report SHALL NOT delay navigation or affect cache and article behavior.

#### Scenario: LCP is finalized or a resource is unavailable
- **WHEN** the browser finalizes a valid LCP observation
- **THEN** the collector emits the known LCP, browser TTFB and available phase measurements once
- **AND** if a required resource timing cannot be observed, the affected breakdown is unavailable and the known LCP can still contribute to the rate

#### Scenario: Only a document timing is available
- **WHEN** an eligible browser can report TTFB and the measurement boundary is reached without a usable LCP
- **THEN** the observation can contribute to TTFB and coverage counts and does not enter the LCP rate denominator

#### Scenario: Reporting is blocked or an event contains invalid data
- **WHEN** the receiver is unreachable or receives an oversized or invalid input
- **THEN** no user-facing failure occurs and invalid data is not included in the report

### Requirement: Cache cohorts expose both latency and slow load impact

The production report SHALL separate hits, misses and other cache states and show counts and coverage. It SHALL report average, P75 and P90 TTFB and LCP for supported cohorts, available average LCP phases and their additive shares, within-cohort rates over 2,500 ms and 4,000 ms, and each cohort's share of measured LCP above 2,500 ms.

#### Scenario: Coverage and grouping differ by metric
- **WHEN** hit or miss rows have limited volume, incomplete phase timing or different population mix
- **THEN** the report discloses the corresponding denominator, missing categories, sampling and comparison limitations
- **AND** it uses matched public-page, device, browser and region cohorts where volume permits before stating a cache-related effect

#### Scenario: One cohort is rare and slow
- **WHEN** a cohort has a high slow rate but accounts for only a small portion of observed slow loads
- **THEN** the report displays both percentages independently

#### Scenario: A historical window predates this measurement
- **WHEN** the report encounters an earlier visit with no reliable same-navigation cache result
- **THEN** it does not infer a cache cohort from a URL, timestamp or CDN cache status
