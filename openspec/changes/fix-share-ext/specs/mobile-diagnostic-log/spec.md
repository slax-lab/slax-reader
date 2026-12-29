## MODIFIED Requirements

### Requirement: Share session records

The iOS share extension and the Android share activity SHALL each write a start record when the share UI opens and exactly one terminal record per invocation, sharing a random session identifier. The terminal record SHALL contain the outcome (`success`, `failed`, or `dismissed`), the last stage reached, a reason code from a fixed set, and the fields available up to that stage:

- input shape: item and attachment counts and offered content type identifiers on iOS; intent action, MIME type, text length, subject presence, URL position in the text, and referrer package on Android; URL source, scheme, host, and length, and title presence;
- preference state: which preference store was read and the read error class if any; sign-out pending; token presence, length, and last four characters;
- environment and endpoint host;
- request result: HTTP status, server error name and response code, Cloudflare ray identifier, native error domain and code or exception class;
- network phase timing for the add-URL request: DNS lookup, TCP connect, TLS handshake, request send, wait for first byte, and response receive durations; total request duration; whether the connection was reused or went through a proxy; negotiated HTTP protocol and TLS version; on failure, the phase in which the request failed; and on iOS the cellular, expensive, and constrained path flags;
- per-stage durations and the message shown to the user.

The share targets SHALL write these records without the main app running. A start record without a terminal record SHALL indicate that the share process ended before completing.

#### Scenario: Source app offers only plain text with a web link
- **WHEN** the iOS extension extracts a link from shared text
- **THEN** the URL source is recorded as `text` and the shared text and full URL are excluded from diagnostics

#### Scenario: Source app offers only plain text
- **WHEN** a share provides no web page result, usable URL item or web link in its text
- **THEN** the terminal record has outcome `failed`, reason `no_url_found`, and lists the offered content type identifiers

#### Scenario: Signed-out share
- **WHEN** the shared preferences indicate sign-out pending or contain no token
- **THEN** the terminal record has reason `signed_out` or `no_token` and no request fields

#### Scenario: Server rejects the share
- **WHEN** the add-URL request returns a non-success status
- **THEN** the terminal record contains the HTTP status, the server error name and code, and the Cloudflare ray identifier

#### Scenario: Network failure
- **WHEN** the request fails with a native network error
- **THEN** the terminal record contains the native error domain and code (iOS) or exception class (Android)

#### Scenario: Slow or timed-out request shows the slow phase
- **WHEN** the add-URL request takes longer than usual or times out
- **THEN** the terminal record contains the duration of each completed network phase and the phase in which it was still running or failed

#### Scenario: User dismisses during a stage
- **WHEN** the user dismisses the share sheet before a result is shown
- **THEN** the terminal record has outcome `dismissed` and the stage in progress
