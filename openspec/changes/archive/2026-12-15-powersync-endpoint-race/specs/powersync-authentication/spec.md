# Spec Delta

## MODIFIED Requirements

### Requirement: PowerSync credentials expire 24 hours minus one second after issuance

The system SHALL issue PowerSync JWTs with integer Unix-second `iat` and `exp` claims such that `exp - iat` equals 86,399, strictly below 24 hours. The token SHALL expire at `exp` and MUST NOT authorize synchronization at or after that timestamp. Issuance SHALL preserve the authenticated user's UUID as `sub`, the `reader-sync` audience, RS256 signing with the configured key identifier, and the existing `{ token, endpoint }` response. The response SHALL additionally carry `endpoints`, a non-empty list of distinct HTTPS PowerSync origins that serve the same synchronization data and accept the same token. When the deployment configures candidate origins, `endpoints` SHALL list them in configured order; otherwise it SHALL contain only `endpoint`. `endpoint` SHALL remain the deployment's existing single endpoint, so a client that ignores `endpoints` connects exactly as before. This policy SHALL NOT change the login token's lifetime.

#### Scenario: Authenticated credential issuance

- **WHEN** an active authenticated user requests PowerSync credentials
- **THEN** the signed token expires exactly 86,399 seconds after its issued-at timestamp
- **AND** its subject, audience, signing metadata, and returned endpoint preserve the existing contract

#### Scenario: Credential expiration boundary

- **WHEN** a correctly signed PowerSync token is validated immediately before its expiration
- **THEN** it is still valid
- **AND** validation at or after expiration rejects the token as expired

#### Scenario: Candidate endpoints are configured

- **WHEN** the deployment configures two candidate PowerSync origins and a user requests credentials
- **THEN** `endpoints` lists both origins in configured order
- **AND** `endpoint` is still the deployment's existing single endpoint

#### Scenario: No candidate endpoints are configured

- **WHEN** the deployment configures no candidate origins
- **THEN** `endpoints` contains exactly the value of `endpoint`

#### Scenario: A client ignores the list

- **WHEN** a client released before this change reads the response
- **THEN** it finds `token` and `endpoint` unchanged and connects to `endpoint`

#### Scenario: Invalid candidate configuration

- **WHEN** a configured candidate is not an HTTPS origin without credentials, path, query or fragment, or the list is empty after trimming, or it repeats an origin
- **THEN** deployment configuration validation fails before any Worker is published
