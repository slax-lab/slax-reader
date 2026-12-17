# content-request-diagnostics Specification

## Purpose

Record bounded API metadata request timings so operators can compare the Edge and Core boundaries using available platform correlation.

## Requirements

### Requirement: Metadata requests expose bounded correlated server logs

The API SHALL record structured entry and response summaries for GET /content/meta at its existing Edge and Core boundaries, including in production. These summaries SHALL reuse the existing timing phases, platform request correlation and an observed module identity/counter. They SHALL NOT contain request URLs/query values, article content, SQL, authentication data or user identity. Production response headers and authorization/caching behavior SHALL remain unchanged.

#### Scenario: Metadata is delivered
- **WHEN** an article metadata request passes through Edge and Core
- **THEN** both boundaries log their scope, entry/response phase, module/call identity and the same available platform Ray ID
- **AND** response summaries include the actual status and their existing numeric timing phases

#### Scenario: A module receives later metadata requests
- **WHEN** more metadata requests use the same JavaScript module instance
- **THEN** their module identity remains the same and the observed request counter advances
- **AND** the counter is not presented as a provider isolate lifecycle or platform queue measurement

#### Scenario: A request fails
- **WHEN** the Core handler returns an existing error response or the Edge binding rejects
- **THEN** its timing summary reflects the response status or failed outcome without exposing error payloads
- **AND** the existing response/error propagation and retry behavior remain unchanged

#### Scenario: Another content endpoint is invoked
- **WHEN** a visit, collection or other content operation is requested
- **THEN** this metadata diagnostic does not emit extra summaries for that operation

### Requirement: Article document timing correlates with its metadata calls

The Web server SHALL correlate an initial `GET /b/<id>` document with its existing backend metadata requests using the available Cloudflare document Ray ID. For each such document with a valid Ray that reaches the normal response lifecycle, the Web server SHALL emit one structured summary with the Ray, document status, cache path, elapsed Web time before response handling, and numeric durations for the cache, metadata and body phases that were exercised. The Edge and Core metadata logs SHALL retain that document Ray for each associated call.

#### Scenario: The document is served from a validated HTML cache entry

- **WHEN** an anonymous article document request finds and validates an eligible HTML cache entry
- **THEN** the metadata validation call carries the document Ray to Edge and Core
- **AND** the Web summary identifies a cache hit and records the reached cache match, validation and cached-body read timings

#### Scenario: The document is rendered on the Web server

- **WHEN** an article document request renders after a cache miss or bypass
- **THEN** the render's metadata call carries the document Ray to Edge and Core
- **AND** the Web summary identifies the cache path and includes metadata fetch and any exercised body-storage phases

#### Scenario: A cached candidate is rejected before rendering

- **WHEN** a cached article candidate fails validation after fetching metadata and the document falls through to server rendering
- **THEN** both metadata calls carry the document Ray and the Web summary records the rejected cache path and both sets of timings
- **AND** the diagnostic can group the two attempts with the document without assuming that the Ray distinguishes the two attempts

#### Scenario: An internal binding also has its own platform Ray

- **WHEN** an article metadata call carries the document Ray and the service binding has a different platform Ray
- **THEN** Edge logs, Core logs and the Web document summary use the document Ray

#### Scenario: A correlation value is missing or supplied through an untrusted header

- **WHEN** an article document request lacks a valid platform Ray or supplies an internal correlation header at public ingress
- **THEN** only the valid platform Ray can be used as document correlation
- **AND** a request without a valid platform Ray proceeds with its ordinary response and no correlated Web summary

### Requirement: Article document diagnostics are bounded and server-side

The new timing summary SHALL be limited to eligible article document requests. It SHALL contain only a platform correlation ID, fixed scope and cache fields, status, and measured durations. Logs SHALL NOT include the article identifier, URL, query values, storage key, credentials, user or device identity, content, or error payload. This diagnostic SHALL preserve the existing response, cache and access semantics.

#### Scenario: Content is requested without an article document

- **WHEN** a client requests the content endpoint directly, refreshes through client-side navigation, or requests a different route
- **THEN** it receives no new Web document summary or document correlation

#### Scenario: An access check fails or a production response is sent

- **WHEN** metadata validation denies access, metadata retrieval fails, or a production article response is sent
- **THEN** the existing cache, error and authorization behavior is preserved
- **AND** no timing or internal correlation header is added to the public response
