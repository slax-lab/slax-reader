# powersync-endpoint-selection Specification

## Purpose
Let Web and Mobile clients pick the fastest reachable of several equivalent PowerSync endpoints for each connection, back off when none is reachable, and report every measurement so endpoint health is visible per host.

## Requirements

### Requirement: Clients choose one candidate endpoint per connection

An authenticated Web or Mobile client SHALL derive its candidate list from the credential response's `endpoints`, keeping only origins (absolute URLs without a path, query or fragment) whose scheme matches `endpoint`'s, in order, without duplicates. When the list is absent or nothing valid remains, the candidates SHALL be `[endpoint]`. With two or more candidates, a race SHALL send one unauthenticated `GET <candidate>/probes/liveness` request to every candidate at the same time, without cookies, credentials or cached responses, through the same HTTP client that carries the PowerSync stream. The first candidate to answer with a 2xx status SHALL win and every request still pending SHALL be aborted at that moment. A candidate that answers with a non-2xx status or fails at the network level SHALL drop out while the others continue. Only the endpoint handed to the PowerSync SDK SHALL receive synchronization requests; every other candidate SHALL receive only liveness requests. The token SHALL NOT be sent to any probe, and token acquisition, caching and refresh SHALL keep their existing behavior.

Web SHALL start a race from a candidate list cached from an earlier credential response as soon as the PowerSync plugin creates its connector, in parallel with local database initialization and any token request. The next connection attempt SHALL use that race instead of starting another when the race started less than 30 seconds earlier and the attempt's candidate list and account match it; otherwise the attempt SHALL start a new race. Each race result SHALL serve one connection attempt. Without a cached list the race SHALL start once the credential response arrives.

Mobile SHALL keep the winner of its latest race, scoped to the account and API origin, and SHALL connect to that endpoint without waiting. Each connection attempt SHALL start a background race whose winner is used by the next attempt. Only when no winner is held, after sign-in, an account or origin change, or an attempt whose held endpoint failed, SHALL the attempt wait for a race. A held endpoint whose connection attempt fails SHALL be discarded, so the next attempt races before connecting.

#### Scenario: The faster endpoint wins
- **WHEN** two candidates are configured and the second answers its liveness request before the first
- **THEN** the second candidate is selected
- **AND** the first candidate's pending request is aborted

#### Scenario: Losing candidates receive no synchronization request
- **WHEN** a race over two candidates selects one of them
- **THEN** `/sync/stream` is requested only on the selected candidate
- **AND** the other candidate received only the aborted or completed liveness request

#### Scenario: Web races during local startup
- **WHEN** a Web client starts with a candidate list cached from an earlier credential response
- **THEN** the race starts before the local database finishes initializing and before any token request completes
- **AND** the SDK's first credential request, made within 30 seconds of the race start, receives the selected endpoint without a second race

#### Scenario: First Web sign-in
- **WHEN** a Web client has no cached candidate list
- **THEN** the race starts when the credential response arrives and the first connection waits for it

#### Scenario: Mobile reuses its held winner
- **WHEN** a Mobile client holds a winner from an earlier race and starts a connection attempt
- **THEN** it connects to the held endpoint without waiting for a probe
- **AND** a background race starts, and its winner is used by the next attempt

#### Scenario: Mobile has no held winner
- **WHEN** a Mobile client connects after sign-in, after an account or API origin change, or after its held endpoint failed
- **THEN** the attempt waits for a race and connects to its winner

#### Scenario: One endpoint fails
- **WHEN** one candidate answers with a 502 status and the other answers with a 200 status later
- **THEN** the candidate that answered 200 is selected

#### Scenario: A single endpoint
- **WHEN** the credential response has no `endpoints`, or it lists only one candidate
- **THEN** no liveness request is sent and the SDK connects to that endpoint exactly as before this change

#### Scenario: Malformed entries
- **WHEN** `endpoints` contains an entry that is not an origin with `endpoint`'s scheme, or repeats an entry
- **THEN** that entry is not raced and the remaining candidates are

#### Scenario: Mobile local development endpoint
- **WHEN** a Mobile development build is configured with a local synchronization endpoint
- **THEN** it connects to that endpoint without a race

#### Scenario: The account or session changes during a Mobile race
- **WHEN** a Mobile user signs out or switches account, or the client pauses synchronization, while probes are pending
- **THEN** every pending probe is aborted and no endpoint from that race is handed to the SDK or held

#### Scenario: The account changes during a Web race
- **WHEN** a Web user signs out or switches account while probes are pending
- **THEN** the race result is not reported under the next account, and the next account's first attempt uses its own credential response

### Requirement: An attempt with no reachable endpoint backs off

When an attempt waits for a race and no candidate answers with a 2xx status within 10 seconds of the race starting, or every candidate drops out sooner, the client SHALL abort any pending probe and the connection attempt SHALL fail. A Mobile background race without a winner SHALL keep no winner and SHALL NOT fail the attempt that started it. The failure SHALL be recorded once as a `connect` phase failure with `stage = 'endpoint_race'` and one `powersync` error record, and SHALL NOT be recorded as a `token` failure. The next attempt SHALL follow the existing reconnect backoff of 5 seconds doubling to 2 minutes, which resets after a successful connection. Offline pauses, foreground returns and account changes SHALL keep their existing effect on that schedule.

#### Scenario: Every endpoint times out
- **WHEN** neither of two candidates answers within 10 seconds
- **THEN** both probes are aborted, one `connect` failure with `stage = 'endpoint_race'` is recorded, and the next attempt starts no earlier than 5 seconds later

#### Scenario: Failures continue
- **WHEN** consecutive races find no reachable endpoint
- **THEN** the attempts are delayed 5, 10, 20, 40, 80 and then 120 seconds

#### Scenario: An endpoint comes back
- **WHEN** a later race finds a reachable endpoint and the stream connects
- **THEN** the failure count resets and a later failure starts again at 5 seconds

#### Scenario: Several Web tabs share one sync worker
- **WHEN** several tabs share one sync worker and a race finds no reachable endpoint
- **THEN** the shared connection follows one backoff schedule and the failure is recorded once

### Requirement: Every race measurement is reported

For each race with two or more candidates, an authenticated top-level Web session or Mobile app session SHALL record one `powersync_endpoint_probe` telemetry row per candidate in `client_errors.errors`, with `message` starting `powersync_endpoint_probe ` followed by the result. Each row SHALL carry a `race_id` shared by the rows of that race, `endpoint_host`, `candidate_count`, `position` (the candidate's zero-based index in the list), and `result`: `win` for the selected candidate, `cancelled` for a request aborted because another candidate won, `failure` for a non-2xx status or network failure, and `timeout` for a request still pending at the deadline. `win` and `failure` rows SHALL carry `duration_ms`, the elapsed milliseconds from the race start to the response or failure; a `failure` row with a response SHALL carry its `status`. `cancelled` and `timeout` rows SHALL omit `duration_ms`. Every `powersync_phase` row for `connect` or `stream` and every `powersync_connection_lost` row that a client records on a connection to an endpoint it selected SHALL carry that endpoint's `endpoint_host`. On Web, when several tabs share one sync worker, only the tab whose connector the worker asked selects the endpoint; the other tabs' rows MAY omit `endpoint_host` or carry the endpoint that tab selected for its own last attempt. Rows SHALL contain only the host, never the full URL, token or response body, and SHALL follow the attribution, bounds and best-effort delivery of the other PowerSync telemetry rows.

#### Scenario: A race with a winner
- **WHEN** a race over two candidates selects the second after 420 ms
- **THEN** two rows share one `race_id`: the second candidate's `win` row with `duration_ms` 420 and the first candidate's `cancelled` row without `duration_ms`

#### Scenario: A race with no winner
- **WHEN** one candidate fails with status 503 after 80 ms and the other is still pending at the deadline
- **THEN** a `failure` row with `status` 503 and `duration_ms` 80 and a `timeout` row are recorded for that race

#### Scenario: A connection on the selected endpoint
- **WHEN** the stream on the selected endpoint connects, applies a download cycle, or is lost
- **THEN** the `connect`, `stream` and `powersync_connection_lost` rows of the client that selected the endpoint carry the selected `endpoint_host`

#### Scenario: No race was run
- **WHEN** a client connects with a single candidate
- **THEN** no `powersync_endpoint_probe` row is recorded

#### Scenario: Telemetry delivery fails
- **WHEN** the client lake rejects or cannot receive a batch containing probe rows
- **THEN** endpoint selection, connection, backoff and uploads continue unchanged

### Requirement: The monitor shows endpoint health per host

The production monitor status card SHALL include a row for PowerSync endpoints, computed from the last 24 hours of `powersync_endpoint_probe` and `powersync_phase` rows, that shows for each endpoint host its share of races won, the P50 and P90 `duration_ms` of its wins, its failure and timeout counts, and its `connect` success P50 and P90, plus the number of races that had no winner. Error counts and alerts SHALL keep excluding `kind = 'telemetry'` rows. When no race was recorded in the window, the row SHALL say so instead of showing zeros.

#### Scenario: Both endpoints report
- **WHEN** races in the last 24 hours selected one host 70 times and the other 30 times
- **THEN** the row shows 70 % and 30 % win shares with each host's win P50 and P90 and connect P50 and P90

#### Scenario: Races with no winner
- **WHEN** some races in the window had no winner
- **THEN** the row shows their count next to the per-host values

#### Scenario: No client has raced yet
- **WHEN** no `powersync_endpoint_probe` row exists in the window
- **THEN** the row states that no endpoint race has been reported
