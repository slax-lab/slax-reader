## ADDED Requirements

### Requirement: Slow image delivery identifies the serving path

For an admitted ordinary non-Range image GET with a valid platform Ray ID that returns HTTP 200 with an image after at least 500 ms of handler time, the proxy SHALL emit exactly one server-side timing summary. The summary SHALL contain only a fixed event name, the image request Ray ID, the serving path, elapsed handler time and numeric millisecond durations for the measured operations that ran.

#### Scenario: A slow edge cache lookup serves the image
- **WHEN** the edge cache supplies an eligible slow response
- **THEN** the summary identifies the edge cache and reports the lookup time
- **AND** it reports no storage or upstream phases

#### Scenario: A slow stored image fills the edge cache
- **WHEN** the edge cache misses and stored image bytes supply the eligible slow response
- **THEN** the summary identifies R2 and reports both lookup times
- **AND** serving the image does not wait for the background cache write or consume the stream for measurement

#### Scenario: Upstream headers arrive before a slow body
- **WHEN** an eligible slow response is fulfilled upstream after storage lookup
- **THEN** the summary distinguishes the time to obtain the upstream response from the time spent reading the upstream body
- **AND** it includes each attempted lookup even if that lookup found no usable image

#### Scenario: A request falls outside the diagnostic
- **WHEN** elapsed time is below 500 ms, the platform Ray is missing or invalid, or a request is rejected, fails, redirects, uses RSS mode or Range, returns non-image media or is not a GET
- **THEN** the proxy emits no new image timing summary and retains existing handling

### Requirement: Image timing preserves existing delivery and privacy

The diagnostic SHALL preserve access checks, status, public headers, response bytes, storage and cache behavior. It SHALL NOT add public timing headers, expose private request values or change delivery to collect data.

#### Scenario: A supported nested or direct signed image is served
- **WHEN** a direct request or a supported nested request reaches a measured path
- **THEN** it retains the same response and cache key and performs no additional fetch or storage operation
- **AND** the summary contains no URL, query, signature, Referer, object key, article identifier, user data, content or error payload
- **AND** the correlation value comes only from the image request's platform Ray
