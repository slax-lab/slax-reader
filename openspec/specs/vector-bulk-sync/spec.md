# vector-bulk-sync Specification

## Purpose
Allow an operator to refresh one identified private article, Collection or user preference at a time using a fixed task-specific secret, with a bounded sequential caller and no dependent refresh cascade.

## Requirements

### Requirement: Task refresh requires its dedicated secret

Every vector task refresh endpoint SHALL require the configured fixed task secret in the X-Vector-Refresh-Secret header. Each Controller SHALL validate it at entry, before canonical path checks, body parsing or target processing. Missing, empty, malformed or mismatching credentials or server configuration SHALL deny. Reader sessions, API keys, team membership and forwarded user identity MUST NOT substitute for this credential. Secrets MUST NOT appear in URLs, request bodies, logs or responses.

#### Scenario: Task request without a user login
- **WHEN** the operator supplies the correct task header and valid target body without Authorization or X-API-Key
- **THEN** the existing whitelist permits the ordinary route lifecycle and the Controller authorizes the requested action without a Reader user session

#### Scenario: User credentials are not task credentials
- **WHEN** a caller supplies only a valid Reader login, API key or forwarded user identity
- **THEN** no task refresh is performed without the task secret

#### Scenario: Task configuration is absent
- **WHEN** Core has no configured task secret
- **THEN** refresh fails closed and performs no target reads, embedding calls or vector mutations

### Requirement: Task authentication preserves existing middleware

The four refresh paths SHALL be added to the existing whitelist. The whitelist predicate, JWT/API-key processing, rate handling and trusted-Edge identity logic SHALL remain unchanged. The secret check SHALL live in a shared utility called by the four Controllers, not in middleware or a separate dispatcher. Edge SHALL use its existing anonymous forwarding path and preserve the custom header; no task-specific forwarding mode or Edge secret configuration SHALL be required. Unrelated routes SHALL keep their existing authentication. The Controller gate SHALL protect both direct Core and Edge-forwarded requests.

#### Scenario: Direct Core request
- **WHEN** a request reaches a task endpoint directly without a valid task secret
- **THEN** Core rejects it even if a forwarded user identity is present

#### Scenario: Router accepts a trailing slash
- **WHEN** a task endpoint is requested with a trailing slash using a Reader JWT or forwarded user identity without the task key
- **THEN** it is rejected before processing, just like the canonical task path
- **AND** pathname normalization does not authorize unrelated prefix or suffix paths

#### Scenario: Key is sent to an unrelated route
- **WHEN** a task key is sent to an ordinary bookmark or recommendation endpoint
- **THEN** the task key does not bypass that endpoint's normal user authentication

### Requirement: Article refresh affects one private article only

`POST /v1/bookmark/vector/refresh` SHALL accept exactly `{user_id, bookmark_id}` with positive safe integers and synchronously process only that private identity using current authoritative state. After native acceptance it SHALL enqueue its receipt on the existing maintenance Workflow for visibility and incremental owner-user/Collection propagation. It MUST NOT re-embed another identity, enumerate subscribers, or claim downstream completion from article acceptance. Invalid bodies remain rejected and dispatch failure remains explicit.

#### Scenario: Two users saved one source
- **WHEN** the request specifies A's identity
- **THEN** only A's article is processed and its existing Workflow updates only A's owner projections, leaving B and subscribers unchanged

#### Scenario: Invalid multi-target body
- **WHEN** the body contains arrays, unknown keys or legacy fields
- **THEN** it is rejected before processing

### Requirement: Each user preference is refreshed directly by user ID

Both preference endpoints SHALL retain the existing `{user_id}` authentication/body contract. Article-preference refresh SHALL publish the current owner aggregate, bootstrapping absent/legacy state once, without rebuilding initialized history or embedding source articles. Collection-preference refresh remains cleanup-only for the retired legacy record; live subscription preference is calculated on demand. Zero usable inputs SHALL clear stale materialized article projections, never create zero vectors.

#### Scenario: User has no eligible subscriptions
- **WHEN** a legacy Collection-preference task is submitted
- **THEN** it clears only the obsolete materialized record without aggregating subscriptions

#### Scenario: Source vector is missing
- **WHEN** eligible inputs include missing and valid vectors
- **THEN** the current aggregate publishes available valid coverage without recursively generating missing sources

#### Scenario: Legacy key is already absent
- **WHEN** a valid authorized legacy task finds no `u:<userId>:collection` record
- **THEN** it returns `empty` with the retirement reason and makes no vector mutation

#### Scenario: Legacy deletion is not visible
- **WHEN** the cleanup delete is accepted but the record is still visible
- **THEN** the endpoint reports pending and the Workflow uses its existing visibility/retry behavior, not successful completion

#### Scenario: Old Workflow resumes
- **WHEN** a queued or resumed user/Collection-preference job executes the new implementation
- **THEN** it executes a retirement-specific step rather than treating a cached historical materialization result as cleanup
- **AND** it never upserts a subscription preference or refreshes any dependency

### Requirement: Collection refresh affects one independent Collection only

`POST /v1/collection/vector/refresh` SHALL accept exactly `{collection_id}` with a positive safe integer numeric ID. It SHALL aggregate that Collection from existing eligible member vectors or remove its obsolete representation according to current state. It MUST NOT fetch source websites, re-embed members or refresh subscribers.

#### Scenario: Collection contains many members and subscribers
- **WHEN** one Collection is submitted for refresh
- **THEN** only its representation is written or removed; members may be read but are not refreshed, and subscribers are not enumerated

### Requirement: The caller sends targets sequentially

The operator caller SHALL use parameterized bounded read-only enumeration and at most one outstanding request. Stages remain article, article-preference and Collection; subscription materialization is retired. Existing identities, scope filters and cursor behavior SHALL remain unchanged. An article repair's downstream Workflow does not authorize re-embedding unrelated articles or subscriber fan-out.

#### Scenario: User has many subscriptions
- **WHEN** subscription materialization is requested
- **THEN** the retired stage is rejected before data or network access

#### Scenario: Earlier request has not completed
- **WHEN** a caller request is in flight
- **THEN** the caller does not start another HTTP task request

#### Scenario: Default bulk refresh
- **WHEN** the caller runs without a selected stage
- **THEN** it processes article, article-preference and Collection targets in that order and performs no subscription-stage enumeration or HTTP request

### Requirement: Scope and failure reporting remain explicit

The caller SHALL support selected supported stage, owner scope, explicit enumeration IDs, exclusive single-stage cursor and enumeration-only dry-run. Article cursors/selection IDs SHALL remain relation enumeration keys while transmitted targets remain raw user/bookmark pairs; article-preference cursors/IDs SHALL remain user IDs and Collection cursors/IDs SHALL remain Collection IDs. Explicit `--kind subscription` SHALL fail before database/network access with reason `subscription_preference_on_demand`; help SHALL explain request-time calculation and the cleanup-only legacy endpoint. The script SHALL obtain the task secret only from environment, report failed/pending targets, continue remaining supported rows and exit nonzero for incomplete work. It MUST NOT add checkpoints, automatic retries, receipt polling, live cleanup or deployment actions.

#### Scenario: Dry-run has no task secret
- **WHEN** the operator performs a supported-stage dry-run with only read-only database configuration
- **THEN** only enumeration and console output occur, with no HTTP, model or index operation

#### Scenario: Provider rejects a selected article
- **WHEN** one article task fails
- **THEN** the script records that target's safe failure, continues later rows and returns a nonzero final exit code

#### Scenario: Retired stage is selected
- **WHEN** `--kind subscription` is supplied with or without other flags
- **THEN** the caller reports its retirement and exits nonzero without opening a database connection, loading credentials or sending an HTTP request

### Requirement: Native outcomes are not overstated

Refresh responses SHALL preserve failed, empty, deleted, written and applicable pending outcomes in the ordinary response envelope. Native write acceptance SHALL not be labelled completed search visibility. Legacy cleanup results SHALL carry their retirement reason and SHALL NOT be described as materialized Collection preferences. Existing refresh authentication evidence SHALL continue to exercise the whitelist plus Controller-entry X-Vector-Refresh-Secret gate; older login/Bearer-based evidence SHALL not replace it. Historical passing counts SHALL NOT close reopened implementation tasks.

#### Scenario: HTTP success contains failed processing
- **WHEN** the transport succeeds but the target result is failed or pending
- **THEN** the operator reports incomplete work rather than counting it as a completed refresh

#### Scenario: Legacy cleanup succeeds
- **WHEN** the retained endpoint completes cleanup of a legacy subscription-preference record
- **THEN** its deleted/empty result and retirement reason distinguish cleanup from preference materialization

### Requirement: Article repair converges downstream through the incremental path

An accepted explicit article repair SHALL arrange owner user and Collection maintenance through the existing idempotent Workflow after article visibility. It SHALL NOT require an operator to rebuild the user's entire history separately or enumerate Collection subscribers. A propagation dispatch failure SHALL remain explicit and must not be reported as complete downstream convergence.

#### Scenario: A previously missing member is repaired
- **WHEN** explicit article repair accepts a new representative
- **THEN** the existing Workflow verifies it and incrementally updates owner projections without subscriber fan-out

#### Scenario: Repair is repeated
- **WHEN** the same article repair is submitted again
- **THEN** current-state maintenance does not add duplicate contribution weight or unnecessarily re-embed unchanged usable sources
