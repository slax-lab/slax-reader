# mobile-upgrade-compatibility Specification

## Purpose
Allow existing mobile installations to upgrade to the Expo application without losing authentication, unsynchronized changes, offline content, or account isolation.

## Requirements

### Requirement: Existing installation and extension identities are preserved

The migration SHALL retain Android identity `com.slax.reader`, iOS identity `app.slax.reader`, iOS extension identity `app.slax.reader.share`, and App Group `group.app.slax.reader`. Native configuration SHALL preserve required callback/entitlement relationships and permit authorized same-signature upgrades with monotonically increasing versions. App-store publication remains a separately authorized operation.

#### Scenario: An existing installation is upgraded
- **WHEN** the migrated build is installed over the original app with the appropriate signing identity
- **THEN** it updates that installation rather than creating a separate app
- **AND** its extension and shared container retain the original relationships

### Requirement: Legacy preferences and shared authentication are migrated safely

During one-time Kotlin reset, the application SHALL retain a usable current account and API environment when available, otherwise make a best-effort import of the old session and necessary identity preferences. Nonessential legacy settings and local reading state need not survive. Unreadable legacy preferences SHALL result in normal signed-out startup instead of blocking application initialization. Main-app and extension authentication MUST remain consistent; pending sign-out MUST win over both current and legacy credentials. Retired preference sources MUST NOT resurrect a previous session, and credentials MUST NOT appear in diagnostics.

#### Scenario: First launch is interrupted during preference migration
- **WHEN** the application exits before reset and minimal session import complete
- **THEN** the next launch resumes the same reset and account decision
- **AND** it does not restore an explicitly signed-out account or publish a partial identity

#### Scenario: Existing session is usable
- **WHEN** a current or readable legacy session identifies the account and API environment consistently and no sign-out is pending
- **THEN** the user keeps that local logged-in identity through reset
- **AND** existing credential checks still gate protected network access

#### Scenario: Legacy preferences are corrupt
- **WHEN** a selected legacy installation has unreadable identity preferences and no usable current identity
- **THEN** old local data is reset and ordinary provider login remains available
- **AND** lossless preference conversion is not a prerequisite to using the app

### Requirement: Pending offline transactions are retained across SDK changes

Ordinary updates of native-created or reset-completed Expo storage SHALL retain local data, pending operation order, transaction boundaries, identifiers and upload semantics. Concurrent competing synchronization owners for one file MUST NOT be opened. The explicit one-time Kotlin-origin reset is an exception: it SHALL discard old queued operations without preservation checks, conversion or upload. This exception MUST NOT apply to offline work created after the reset.

#### Scenario: Offline edits exist before upgrading
- **WHEN** a user upgrades with pending offline changes
- **THEN** a recognized unreset Kotlin installation discards those legacy changes with the old database, while ordinary native-created or reset-completed Expo storage retains its pending changes
- **AND** the Kotlin reset downloads cloud state without replaying discarded operations or deleting cloud records

#### Scenario: Offline edits exist after the reset
- **WHEN** a user creates offline changes in new storage and restarts or installs an ordinary Expo update
- **THEN** the changes remain pending and upload with normal ordering when connectivity returns
- **AND** the completed legacy reset does not run again

### Requirement: Synchronization preserves retries and rejection handling

Synchronization SHALL preserve credential refresh, schema/protocol parameters, previous-value metadata differences, ordered batched uploads, atomic transaction completion, and existing rejection isolation. Retryable network/server failures SHALL retain operations for retry; malformed transactions SHALL follow the source's isolated HTTP 400 handling without discarding adjacent valid transactions.

#### Scenario: One transaction causes an upload rejection
- **WHEN** a batch receives the source's malformed-request rejection
- **THEN** transactions are isolated with the existing behavior
- **AND** valid neighboring transactions can complete while retryable failures remain pending

### Requirement: Cached content and reading metadata remain usable

Ordinary updates of native-created or reset-completed Expo storage SHALL retain existing cache and reading behavior. The one-time Kotlin reset SHALL discard legacy offline assets, cache metadata, local AI results and reading positions; cloud-backed records and content SHALL be reacquired using the normal sync and cache policy. Personal and collection content MUST remain account/owner-scoped. Ordinary cache cleanup MUST NOT erase new unsynchronized business operations.

#### Scenario: A cached collection article is opened offline after upgrade
- **WHEN** a user opens an article whose cache existed before upgrading
- **THEN** legacy cache discarded by Kotlin reset is unavailable until normal reacquisition, while an ordinary Expo upgrade retains its existing cache
- **AND** cloud content remains unchanged and subsequent access uses the correct owner identity

#### Scenario: A cached article was created after reset
- **WHEN** the application restarts or receives an ordinary Expo update
- **THEN** its normal cached content and reading state remain usable
- **AND** legacy reset does not remove them again

### Requirement: Account lifecycle prevents stale-user state

Startup SHALL present the route selected by local identity while credential refresh occurs. Sign-out, account switching and deletion SHALL isolate the correct prior-account state before another account accesses it. Stale unauthorized responses MUST NOT clear a newer valid session. During selected Kotlin reset, old database readiness MUST NOT be required to finish local sign-out or accept subsequent authentication after cleanup; historical upgrade and cleanup blockers SHALL be retired together. This does not permit cross-account access before reset completes.

#### Scenario: An old request fails after token refresh
- **WHEN** an old-token request receives an unauthorized response after a new token is stored
- **THEN** the current valid session remains intact
- **AND** account data retain their correct owner

#### Scenario: The active account changes
- **WHEN** the user signs out or switches account
- **THEN** prior-user data and synchronization are isolated before the new account accesses services
- **AND** cached content, comments and shared-extension credentials do not leak between users

#### Scenario: A rejected credential is replaced without deleting offline edits
- **WHEN** an active native-created or reset-completed account requires reauthentication
- **THEN** the existing provider flow accepts only that same account without deleting its new offline work
- **AND** another provider account cannot replace its scoped data through reauthentication

#### Scenario: Legacy migration failure left sign-out pending
- **WHEN** a selected Kotlin-origin installation contains pending sign-out from a failed old database cleanup
- **THEN** reset removes old local storage and completes sign-out without opening the old database
- **AND** the old bearer is not restored and successful subsequent provider/backend authentication is not rejected by the obsolete pending state

#### Scenario: Sign-out cleanup is interrupted
- **WHEN** sign-out fails or the process stops during cleanup
- **THEN** persisted sign-out intent prevents old protected requests, shares and credential restoration
- **AND** selected Kotlin reset completes that cleanup without opening the old database, while ordinary native-created or reset-completed storage retries normal cleanup without selecting legacy reset again

#### Scenario: Local identity cannot be restored
- **WHEN** old preference decoding fails before local identity can be published
- **THEN** the application completes the selected reset and presents ordinary login
- **AND** repeated startup does not retry the same lossless import or revive old credentials

### Requirement: Main API credentials refresh on a daily foreground lifecycle

The main API JWT SHALL be refreshed when 86,400 seconds have elapsed since the last successful refresh, checked at startup, foreground return and before authenticated request or sync-credential use. Cold startup SHALL select and immediately present Login or the authenticated shell after reading local logged-in state, without waiting for refresh, sync or initialization. Protected requests SHALL await due main refresh and asynchronous PowerSync connection SHALL await valid scoped credentials; these network gates MUST NOT block local route presentation or be bypassed by it. Cached data SHALL hydrate only after genuine ownership/migration verification, with localized loading/failure inside the shell rather than global blank UI or unverified cross-account access. An active foreground deadline SHALL cover continuous use without restart; background SHALL cancel scheduling and foreground SHALL re-evaluate due state, without an OS background service. Concurrent triggers SHALL share one account/API-origin-owned refresh. Only successful refresh SHALL advance its persisted timestamp; failures SHALL use bounded retry/backoff without resetting account/local data or logging tokens. Known expired credentials MUST NOT be treated as valid. Any definitive authentication transition SHALL match the current token/generation; stale failures or 401 responses MUST NOT clear a newer session.

#### Scenario: A cold process starts with stale persisted credentials
- **WHEN** real runtime startup restores a main session last refreshed two days ago and expired PowerSync credentials while main refresh is deferred
- **THEN** the locally chosen route/shell appears before deferred refresh or initialization resolves, while protected API/PDF/sync requests remain behind network readiness
- **AND** cached data appears only after ownership/migration checks; successful main refresh precedes valid sync acquisition/connection without a stale-bearer dispatch

#### Scenario: Database admission fails after the shell is presented
- **WHEN** local identity is known but asynchronous database ownership/migration admission is pending or fails
- **THEN** the shell remains visible with localized data loading or upgrade failure
- **AND** no unverified or previous-account data is accessed, and late initializer results cannot publish after stop or account/origin replacement

#### Scenario: Cold-start refresh cannot reach the network
- **WHEN** the awaited startup refresh fails from offline or transient network conditions
- **THEN** safe cached local UI and queued writes remain intact while protected network work stays blocked or bounded-retryable
- **AND** neither detached ignored refresh nor fabricated authentication permits stale requests; definitive current-token rejection may require reauthentication without destructive local-data reset

#### Scenario: The daily deadline occurs during continuous foreground use
- **WHEN** the last successful main refresh reaches the 86,400-second boundary while API and sync work also request credentials
- **THEN** one refresh serves the concurrent callers and the next deadline follows its successful completion
- **AND** failed attempts neither advance the success timestamp nor cause an unbounded request-driven retry loop

#### Scenario: The app resumes after a refresh deadline
- **WHEN** the application returns after backgrounding past the daily deadline
- **THEN** it rechecks and refreshes before due authenticated request/sync use without requiring a restart
- **AND** offline or timeout failure preserves local data, queued writes and account context while exposing bounded recovery rather than a destructive reset

#### Scenario: Account or origin changes while refresh is pending
- **WHEN** a refresh response or old-token 401 arrives after token rotation, sign-out, account replacement or API-origin change
- **THEN** obsolete success/failure cannot mutate the new session or reactivate its old timers
- **AND** no previous-account token is returned to the new request or synchronization scope

### Requirement: PowerSync credential caching follows actual signed expiry

The client SHALL cache the server-issued PowerSync JWT according to its actual finite `exp`, scoped to account/session generation and configured API origin. It SHALL honor the server's actual lifetime, including the observed 300-second issuance, rather than assume a 24-hour contract. It SHALL refresh automatically within a documented pre-expiry safety window appropriate to that lifetime, share concurrent acquisition, and return `expiresAt` using the installed SDK's exact supported type and semantics. Invalid, missing or expired expiry MUST NOT enter a reusable cache; the client MUST NOT extend validity with an arbitrary fixed cache duration or treat decoded claims as signature verification. Due main API refresh SHALL precede sync-token acquisition without recursion. The PowerSync UUID subject and main API encoded ID SHALL be treated as distinct wire representations, without replacing account/origin ownership checks with raw-string equality. Rejection, expiry or scope change SHALL invalidate the relevant lease and use supported SDK credential renewal/reconnection while preserving one database owner and pending CRUD.

#### Scenario: A cached sync token reaches its safety window
- **WHEN** a current account/origin's cached JWT approaches its actual expiration
- **THEN** the connector and SDK coordinate one fresh credential acquisition and expose the returned expiry to the SDK
- **AND** the client neither reuses an expired token nor fabricates another 24 hours of validity

#### Scenario: The server issues a five-minute sync credential
- **WHEN** an authorized response issues a valid 300-second JWT with a UUID subject distinct from the main API encoded ID
- **THEN** the client honors its actual expiry and appropriate safety window within the active account/origin scope
- **AND** neither the shorter lifetime nor the different wire identifier alone is treated as an invalid credential or permission to extend signed validity

#### Scenario: Issued expiry is invalid
- **WHEN** the server credential has missing, malformed or already-expired expiry
- **THEN** it is not reused and the invalid expiry is reported without changing signed validity
- **AND** bounded recovery preserves local data and queued writes

#### Scenario: Sync credentials are renewed during pending uploads
- **WHEN** credentials expire or are rejected while local CRUD remains queued
- **THEN** supported renewal/reconnection retains transaction order and the same legitimate database owner
- **AND** old-generation credential responses cannot repopulate a replaced account/origin cache or discard uploads

### Requirement: Android storage admission tolerates equivalent application-root aliases

Android storage handling SHALL treat operating-system aliases of the same trusted application root as equivalent. Native-created and reset-completed storage SHALL reopen its normal slot without an alias-only failure. A selected one-time Kotlin reset SHALL remove only approved app-owned slots, independent of legacy binding/schema validity; previously adopted Kotlin storage is reset rather than preserved. Redirected child directories or paths outside approved roots MUST NOT be followed for opening or deletion. Outside the selected reset, missing or inconsistent established storage MUST NOT trigger arbitrary destructive replacement.

#### Scenario: A new installation starts through an application-root alias
- **WHEN** Android supplies a legitimate ancestor alias and the native slot does not exist
- **THEN** startup resolves and initializes the intended slot within the same application root
- **AND** equivalent path spellings do not cause recovery failure

#### Scenario: An established native database reopens through an application-root alias
- **WHEN** Android exposes a native-created or reset-completed database through a legitimate ancestor alias
- **THEN** startup reopens the same native slot
- **AND** its current data and pending operations remain intact

#### Scenario: A previously adopted legacy database reopens through an alias
- **WHEN** an unreset Kotlin-origin installation identifies a previously adopted legacy database and the application-root path spelling changes only through a legitimate operating-system alias
- **THEN** startup resolves that same legacy database through the alias and applies the bounded one-time reset instead of reopening it for use
- **AND** its legacy queued operations are discarded rather than preserved, and no fresh database is substituted at a different path

#### Scenario: An application child directory is redirected
- **WHEN** a designated files/database child points away from its approved slot
- **THEN** storage handling does not open, delete or initialize the redirected target
- **AND** it exposes a local recovery condition rather than bypassing containment

#### Scenario: An established database cannot be verified
- **WHEN** an established database is missing, its file is redirected, its stored owner or identity does not match, or the normal native database cannot be opened because of a real I/O or SQLite initialization error
- **THEN** startup exposes the existing recovery or retry behavior without deleting the original remaining files or creating an empty replacement
- **AND** alias compatibility does not authorize bypassing verification; obsolete adoption/installation records are not consulted, and an absent normal database can be initialized at its fixed owned slot without selecting Kotlin reset

#### Scenario: A development-fresh startup uses the same application-root alias
- **WHEN** explicit development-fresh mode starts through a legitimate ancestor alias
- **THEN** it resolves the expected native slot
- **AND** development mode does not become a fallback for production reset or ownership failures

### Requirement: Kotlin-origin installations reset local data once

On Android and iOS, a recognized old Kotlin installation SHALL discard its old local database and account caches once and create a new local database for cloud synchronization. The same policy SHALL cover previously adopted, failed and partially migrated Kotlin-origin storage. It MUST NOT attempt old database adoption, require its schema or contents to pass preservation checks, or require opening it before removal. Legacy unsynchronized changes and offline-only state SHALL be discarded intentionally; server records MUST NOT be deleted or receive replayed legacy changes.

#### Scenario: A normal old-app installation upgrades
- **WHEN** an old Kotlin installation launches the new application before its one-time reset has completed
- **THEN** its old database and account caches are discarded and a new database is created, regardless of whether the old database could have been migrated
- **AND** cloud-backed content returns through normal synchronization rather than old database adoption

#### Scenario: An earlier upgrade already failed or adopted the legacy file
- **WHEN** a Kotlin-origin installation contains an old accepted, opening or failed adoption state
- **THEN** the new reset replaces that old local storage without consulting its preservation outcome
- **AND** obsolete upgrade and cleanup state does not trap the user in an old migration error

#### Scenario: A recognized legacy database is unreadable
- **WHEN** the old database has an unsupported structure or unreadable contents but its app-owned files can be removed
- **THEN** reset completes without successfully opening or validating that database
- **AND** normal login and synchronization can proceed on new storage

#### Scenario: Reset is interrupted
- **WHEN** the process exits before local reset completes
- **THEN** the next launch finishes the same reset before account services can publish data or new writes
- **AND** interruption after reset completion does not discard data created afterward

#### Scenario: A normal Expo installation starts or upgrades
- **WHEN** an installation is native-created Expo storage or has already completed the one-time reset
- **THEN** its database, new pending operations and offline data are not reset
- **AND** a missing new marker, app-version change, network failure, expired credential or temporary file lock alone does not select destructive reset

#### Scenario: Cloud refill is offline
- **WHEN** reset completes without network access
- **THEN** the application presents normal login or a usable empty/loading authenticated shell with network retry
- **AND** it downloads cloud data after connectivity returns without resetting again

#### Scenario: A deletion target is outside the owned storage boundary
- **WHEN** any cleanup target or child directory is redirected away from its approved application storage slot
- **THEN** the application rejects the reset before creating a new reset marker or deleting any old/new database, cache or preference data
- **AND** repeated attempts preserve the same data until the unsafe path is corrected; a later safe attempt can complete normal reset
