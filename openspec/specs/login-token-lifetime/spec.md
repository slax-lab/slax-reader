# login-token-lifetime Specification

## Purpose
Define the configured lifetime of Reader login JWTs while preserving signed expiry enforcement and the existing session renewal mechanism.

## Requirements

### Requirement: Login tokens support the configured 60-day lifetime

The public API configuration template SHALL set `JWT_EXPIRES` to `5184000` seconds. Login and existing renewal SHALL issue JWTs using the selected environment's configured lifetime; with this value, `exp - iat` SHALL equal 5,184,000 seconds. Deployment SHALL continue using its selected private configuration as the authoritative runtime source. No independent refreshToken or new renewal endpoint SHALL be introduced.

#### Scenario: New login or renewal uses updated configuration

- **WHEN** login or existing renewal signs a token with `JWT_EXPIRES` set to `5184000`
- **THEN** the token's signed lifetime is exactly 60 days
- **AND** existing identity, issuer, audience and signature requirements remain enforced

### Requirement: Token expiry remains bound to signed claims

Changing configuration SHALL NOT extend an already issued JWT. Verification SHALL continue rejecting a token at or after its signed `exp`, even when a browser cookie persists longer.

#### Scenario: Existing token was issued for 30 days

- **WHEN** a previously issued 30-day token is verified after its signed expiration under the updated configuration
- **THEN** verification rejects it until the user authenticates again

#### Scenario: New token reaches its 60-day expiry

- **WHEN** a new 60-day token is verified immediately before its signed expiration
- **THEN** verification accepts it if its other claims and signature are valid
- **AND** verification rejects it at and after expiration

### Requirement: Web persists the login cookie through a server response

Web SHALL store the login JWT with an HTTP `Set-Cookie` response from its own origin rather than a script cookie write, so browser limits on script-written cookies do not shorten the session. The cookie SHALL keep the existing name, `Path=/`, configured domain, and 60-day lifetime, and SHALL use `SameSite=Lax` and `Secure` on HTTPS. The endpoint MUST reject requests without an exact same-origin `Origin` and values that are not JWT-shaped, without setting a cookie. Its responses MUST NOT be cached and it MUST NOT log the token. If the endpoint fails during login, Web SHALL report the login as failed without writing a script cookie.

#### Scenario: Login stores a server-issued cookie
- **WHEN** a user completes Web login
- **THEN** the login cookie is set by the session endpoint's response with the configured name, domain, path, and a 60-day lifetime
- **AND** page scripts can still read it for authenticated requests

#### Scenario: Daily refresh replaces the cookie through the server
- **WHEN** the daily token refresh receives a valid replacement token
- **THEN** the replacement is stored through the session endpoint
- **AND** the refresh completes only after that write finishes
- **AND** an endpoint failure keeps the existing cookie

#### Scenario: Another site attempts to set a session
- **WHEN** a request to the session endpoint has a missing or different `Origin`
- **THEN** it is rejected and no cookie is set

#### Scenario: Session endpoint fails during login
- **WHEN** the session endpoint is unreachable or returns an error after a successful login exchange
- **THEN** login is reported as failed and no script-written login cookie is stored
