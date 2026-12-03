# Spec Delta

## Purpose

Make social and YouTube bookmark saves resilient to malformed source URLs and partial provider failures while preserving useful, privacy-safe failure diagnostics.

## ADDED Requirements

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

### Requirement: Weixin fallback failures retain provider-specific diagnostics

When Weixin capture exhausts its existing providers, the system SHALL preserve sanitized failure categories for the attempted providers and SHALL NOT describe every exhausted result solely as a Zyte timeout. Existing provider ordering and business-terminal handling SHALL remain intact.

#### Scenario: All Weixin providers fail

- **WHEN** TikHub and the configured legacy providers all fail for a Weixin article
- **THEN** the final diagnostic distinguishes the attempted provider failures without exposing tokens, signed URLs, article bodies, or full response payloads

### Requirement: Direct Zhihu answers can use the parent question as fallback

When a direct answer-detail request fails, the system SHALL attempt the existing parent-question answer-list endpoint and select the requested answer by ID when available. If neither path yields the requested answer, the existing bounded failure behavior SHALL apply.

#### Scenario: Answer list contains the requested answer

- **WHEN** answer-detail retrieval fails but the parent question's answer list contains the requested answer with usable content
- **THEN** the system saves that answer body with its question title and original answer URL

#### Scenario: Answer is unavailable through both paths

- **WHEN** answer-detail retrieval fails and the parent-question answer list fails or does not contain the requested answer
- **THEN** the system applies the existing bounded capture-failure behavior without inventing partial content
