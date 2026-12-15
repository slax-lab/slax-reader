# bookmark-capture-reliability Specification

## Purpose
Make social and YouTube bookmark saves resilient to malformed source URLs and partial provider failures while preserving useful, privacy-safe failure diagnostics.

## Requirements

### Requirement: YouTube watch saves require a valid video identifier

The API SHALL reject a YouTube watch URL without a valid video ID before creating bookmark or relation state and SHALL emit safe diagnostic details. Other YouTube page types SHALL retain their existing behavior.

#### Scenario: Invalid watch URL is rejected without partial state

- **WHEN** a save request contains a YouTube `/watch` URL without a valid video ID
- **THEN** the API rejects the request before creating a bookmark or user-bookmark relation and returns the existing parameter-error response

#### Scenario: Non-watch YouTube page remains supported

- **WHEN** a user saves a YouTube channel, playlist, or other non-watch page
- **THEN** the new video-ID guard does not reject it solely because it has no video ID

### Requirement: Save failures preserve safe diagnostic causes

The API SHALL record the available exception name or safe error category for rejected `/add` requests. Diagnostic output MUST NOT include request bodies, article content, credentials, authorization data, API secrets, full URLs, or URL query strings.

#### Scenario: Rejected add request emits safe diagnostics

- **WHEN** an `/add` request is rejected by validation or an existing save-policy error
- **THEN** a log contains the route and sanitized exception name or category without the target URL query, article content, or credentials

### Requirement: Pre-workflow failure alerts exclude URL queries and user-input rejections

Pre-workflow save failure alerts SHALL carry only the origin and path of the target URL and SHALL NOT be emitted for parameter-validation rejections, which are client input errors rather than system faults.

#### Scenario: System failure alert strips the URL query

- **WHEN** a save request fails with a system error and a pre-workflow failure alert is pushed
- **THEN** the alert target URL contains only its origin and pathname, without the query string, credentials, or fragments

#### Scenario: Parameter rejection does not raise an alert

- **WHEN** an `/add` or `/add_url` request is rejected with the existing parameter error
- **THEN** the error is returned to the caller and no pre-workflow failure alert is pushed

### Requirement: Weixin fallback failures retain provider-specific diagnostics

When Weixin capture exhausts its existing providers, the system SHALL preserve sanitized failure categories for the attempted providers and SHALL NOT describe every exhausted result solely as a Zyte timeout. Existing provider ordering and business-terminal handling SHALL remain intact.

#### Scenario: All Weixin providers fail

- **WHEN** TikHub and the configured legacy providers all fail for a Weixin article
- **THEN** the final diagnostic distinguishes the attempted provider failures without exposing tokens, signed URLs, article bodies, or full response payloads
