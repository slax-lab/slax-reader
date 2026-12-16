## ADDED Requirements

### Requirement: The comparison site can time public Discovery

The Web Discovery GET handler SHALL allow exactly `https://global.fakeoai.me` to read the response and resource timing of a successful anonymous, non-personalized request without a session token or Authorization header. It SHALL keep the response private and non-cacheable, vary by Origin and never grant credentialed browser access.

#### Scenario: The benchmark requests public data

- **WHEN** the comparison origin requests Discovery without credentials and the upstream returns the public feed
- **THEN** it can read and time the usual JSON response without a credential grant

#### Scenario: No eligible origin or public result

- **WHEN** the origin is absent or different, a token or Authorization header is present, the feed is signed in or personalized, or the upstream fails
- **THEN** the handler grants no cross-origin read or timing access and keeps its existing behavior
