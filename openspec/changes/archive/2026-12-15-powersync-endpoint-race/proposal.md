# Proposal

## Why

Every client connects to PowerSync through one host, `slax-reader-powersync-sg-api.slax.com`, so a user whose route to that edge is slow or broken has no alternative. The same PowerSync instance is now also reachable through two CDN front doors, `slax-reader-powersync-aws-api.slax.com` (CloudFront) and `slax-reader-powersync-cf-api.slax.com` (Cloudflare). The change requester wants new clients to try every front door concurrently, keep the first one that answers, cancel the rest, back off when none answers, and report each measurement so the monitor shows which path users actually get.

## What Changes

- `/v1/sync/token` keeps its `token` and `endpoint` fields unchanged and adds `endpoints`, the ordered list of candidate PowerSync origins from a new optional Worker variable `POWERSYNC_API_URLS`. Without the variable, `endpoints` contains only `endpoint`. Clients that do not read `endpoints` keep connecting to `endpoint`.
- New Web and Mobile clients choose one candidate per connection by racing an unauthenticated liveness request to every candidate through the same HTTP client that carries the PowerSync stream. The first candidate to answer with a 2xx status wins and the others are aborted, so only the winner ever receives a sync request. Web starts the race from the cached list while the local database initializes, so the race overlaps startup instead of delaying the connection. Mobile startup has no such wait, so the Mobile runtime keeps the latest winner itself, connects to it immediately, and refreshes it with a background race on every attempt; only an attempt without a held winner waits for a race. Mobile also hands the SDK its own fetch implementation, so the race and the stream share one native client by construction. When an attempt that waits for a race finds no candidate answering within 10 seconds, the attempt fails as a `connect` failure and the existing reconnect backoff (5 s doubling to 2 min) schedules the next attempt. The cached token is reused for that attempt.
- One candidate, a response without `endpoints`, or the Mobile local development endpoint skips the race and behaves exactly as today.
- Each race with two or more candidates records one `powersync_endpoint_probe` telemetry row per candidate in `client_errors.errors`: race id, endpoint host, result (`win`, `cancelled`, `failure`, `timeout`) and the measured duration where one exists. `connect` and `stream` phase observations on a raced endpoint carry its `endpoint_host`.
- The private configuration sets `POWERSYNC_API_URLS` to the two CDN origins for beta and prod (and the legacy main copy). Dev stays on its single endpoint.
- The monitor (`slax-reader-monitor`) adds a 同步 CDN row: per-host win share, winning response P50/P90, failures and timeouts, races with no winner, and connect P50/P90 per host.

## Capabilities

### New Capabilities

- `powersync-endpoint-selection`: how Web and Mobile choose one of several equivalent PowerSync endpoints for each connection attempt, what happens when none answers, and how each race is reported.

### Modified Capabilities

- `powersync-authentication`: credential issuance additionally lists the candidate sync endpoints while keeping the existing `{ token, endpoint }` contract.

## Impact

- API: `SyncOrchestrator.signToken`, the sync controller response, Worker variable typing, runtime key list and deploy configuration validation.
- Shared: a new endpoint-race function in `packages/frontend-utils`, used by both clients.
- Web: `local-first/connector.ts` credential parsing, cache and race, and the PowerSync plugin's telemetry and failure classification.
- Mobile: `data/connector.ts`, `data/api.ts`, `data/preferences.ts` (one new cached key) and `data/runtime.ts` telemetry and failure classification.
- Private configuration repository `slax-reader-config`: `api/prod.toml`, `api/beta.toml`, `api/main.toml`.
- Monitor repository `slax-reader-monitor`: one new query and one new card row.
- No database, schema, PowerSync sync rule or upload path change. Uploads keep going to the Slax API.

## Sequencing

The in-flight changes `client-error-diagnostics` and `powersync-telemetry-direct-lake` carry delta specs for `powersync-client-telemetry` and `powersync-reconnect-backoff`. This change adds no delta to either capability. It describes its own telemetry and its use of the existing backoff in `powersync-endpoint-selection`, so it can be archived independently. The configuration change merges before the API change, and the API change deploys before clients depend on `endpoints`; clients also work against an API that does not send it yet.

## Non-goals

Racing full `/sync/stream` connections, changing the SDK or patching its sync worker, switching endpoints in the middle of an established stream, the Extension's own code (its bridge frame runs the Web client and races like it, without telemetry), exposing `cf-ray` or `Timing-Allow-Origin` on the two CDN hosts, and alerting on CDN health.

## Version decision

Mobile ships this code. Whether to increment its `version` and `buildNumber` is the change requester's decision before delivery. Web deploys without a package version, and the Extension is unaffected.
