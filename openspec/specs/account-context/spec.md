# account-context Specification

## Purpose
Provide one account context for local ownership, server identity, and account-scoped UI state so KOC availability, bookmark readiness, and onboarding cannot borrow identity from one another or from stale requests.

## Requirements

### Requirement: Local and server identity have separate trust levels

The system SHALL expose an opaque local account key derived from the current session token only for namespacing local browser and database state. It SHALL NOT persist a raw JWT or raw email as an account key. It SHALL expose a server user ID only after a successful current-session `/v1/user/me` response with a valid positive integer ID. A local account key or cached profile SHALL NOT authorize a server promotion claim or represent a verified server identity.

#### Scenario: API identity succeeds
- **WHEN** the current token receives a valid `/v1/user/me` response
- **THEN** the account context contains the token-scoped local key and the verified server user ID
- **AND** server-dependent flows may use the server user ID

#### Scenario: API identity fails
- **WHEN** `/v1/user/me` is unavailable, malformed, unauthorized, or times out
- **THEN** the context retains only the local scope when it can be derived safely
- **AND** it does not manufacture a server user ID or server authorization result

### Requirement: Account changes invalidate stale work

The system SHALL advance an account generation whenever the session token changes, is cleared, or is replaced by another account. A response or callback created under an older generation SHALL NOT update the current account context, onboarding markers, local ownership binding, promotion state, or navigation.

#### Scenario: Late identity response after logout
- **WHEN** a `/v1/user/me` response arrives after the session token has been cleared
- **THEN** the response is discarded
- **AND** no user profile or local owner is attached to the cleared session

#### Scenario: Late response after account switch
- **WHEN** account A's identity response arrives after account B is active
- **THEN** account B's context remains unchanged by account A's response
- **AND** account A's pending or dismissed onboarding state is not applied to B

### Requirement: Context status is explicit

The account context SHALL distinguish an empty context, a locally scoped but server-unverified context, a server-ready context, and a stale context. Consumers SHALL be able to require the status appropriate to their operation instead of treating a missing server ID as a generic KOC error.

#### Scenario: Local offline startup
- **WHEN** the current token has a valid local key but the API is unavailable
- **THEN** the context is locally scoped and server-unverified
- **AND** local data consumers may continue only if their ownership and synchronization checks also pass

#### Scenario: No session
- **WHEN** no usable session token exists
- **THEN** the context is empty
- **AND** neither local onboarding nor KOC promotion is treated as authenticated

#### Scenario: Same-token server outage
- **WHEN** a previously verified session later cannot refresh `/v1/user/me`
- **THEN** the server user ID is unavailable for new server-dependent operations
- **AND** the local account scope remains usable for owner-checked offline data

### Requirement: Account-scoped page data persists across same-account generations

Page data that was loaded for the current account SHALL remain displayed when the account context generation advances without a change of local account key, such as a token rotation for the same account or a failed server identity check for an unchanged token. Such an advance SHALL NOT blank the page, discard the displayed data, remount account-scoped panels, or refetch that data. A change of local account key, including login, logout and account switch, SHALL keep clearing prior account-scoped data immediately and reloading it for the new context.

#### Scenario: Daily token rotation on an open reader page
- **WHEN** the owner has a server-rendered bookmark reader page open
- **AND** the daily token refresh replaces the session token with a new token for the same account
- **THEN** the article, its highlights and the open side panel stay displayed throughout
- **AND** the rotation does not cause the page to request the bookmark content or its marks again

#### Scenario: Identity check fails for the current token
- **WHEN** a `/v1/user/me` check fails while a bookmark reader page is open and the session token is unchanged
- **THEN** the displayed article and highlights stay in place without being fetched again

#### Scenario: Another account becomes active on an open reader page
- **WHEN** the user logs out or another account becomes active while a bookmark reader page is open
- **THEN** detail loaded for the previous account is removed immediately
- **AND** the page loads the detail again for the new context, and responses started for the previous account cannot populate it

#### Scenario: Hydrating detail rendered for another account
- **WHEN** the browser's current account differs from the account the server rendered the reader page for
- **THEN** the server-rendered detail is not displayed and the page loads the detail for the current account
