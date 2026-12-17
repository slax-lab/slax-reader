# backend-analytics-telemetry Specification

## Purpose
Provide useful, low-severity GA4 delivery diagnostics without interrupting product requests or exposing analytics credentials and other sensitive data.

## Requirements

### Requirement: GA4 delivery failures are logged at log level with sanitized causes

The system SHALL use `console.log` rather than `console.error` for GA4 delivery failures. Thrown delivery failures SHALL include the sanitized underlying error name and message or safe error category. Log output MUST NOT include API secrets, credentials, full URLs, query strings, request bodies, or raw provider payloads.

#### Scenario: Network or redirect failure

- **WHEN** the GA4 request throws a network, redirect, or response-reading error containing a URL with an `api_secret` query parameter
- **THEN** a `console.log` entry includes the sanitized error details and does not contain the secret, full URL, or query string

### Requirement: HTTP delivery failures are detected explicitly

The system SHALL treat a non-2xx GA4 response as a delivery failure and log its HTTP status at log level. A non-2xx response SHALL NOT be treated as successful delivery, and GA4 failure handling SHALL NOT fail the originating product request.

#### Scenario: GA4 returns HTTP 429

- **WHEN** GA4 returns HTTP 429
- **THEN** the system emits a `console.log` entry identifying the 429 delivery failure and the originating product request is allowed to complete normally

#### Scenario: GA4 returns HTTP 500

- **WHEN** GA4 returns HTTP 500
- **THEN** the system emits a `console.log` entry identifying the 500 delivery failure without logging the raw response body
