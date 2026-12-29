# Content request diagnostics delta

## MODIFIED Requirements

### Requirement: Article document diagnostics are bounded and server-side

The Web timing summary SHALL be limited to eligible article document requests. It SHALL contain only a platform correlation ID, fixed scope and cache fields, status, and measured durations. Logs SHALL NOT include the article identifier, URL, query values, storage key, credentials, user or device identity, content, or error payload. This diagnostic SHALL preserve the existing response, cache and access semantics. Eligible successful document responses SHALL carry at most one enum-only application cache result for Web performance measurement.

#### Scenario: Content is requested without an article document

- **WHEN** a client requests the content endpoint directly, refreshes through client-side navigation, or requests a different route
- **THEN** it receives no new Web document summary or document correlation

#### Scenario: An access check fails or a production response is sent

- **WHEN** metadata validation denies access, metadata retrieval fails, or a production article response is sent
- **THEN** the existing cache, error and authorization behavior is preserved
- **AND** no granular server timing or internal correlation value is added to the public response

#### Scenario: A successful article document exposes its cache result

- **WHEN** an eligible production Web article document returns successfully with a known application HTML-cache decision
- **THEN** the final response exposes only that decision as a fixed enum for browser performance measurement
- **AND** the cache result is determined for this delivery and is never inherited from the response that originally populated the cache
