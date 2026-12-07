# Tasks

## 1. Configuration and API

- [x] 1.1 In `slax-reader-config`, add `POWERSYNC_API_URLS = "https://slax-reader-powersync-aws-api.slax.com,https://slax-reader-powersync-cf-api.slax.com"` beside `POWERSYNC_SG_API_URL` in `api/prod.toml`, `api/beta.toml` and the legacy `api/main.toml`, leave dev unchanged, and document it in the README; verify that each file parses as TOML and that `loadConfig` accepts it once 1.2 lands.
- [x] 1.2 Declare optional `POWERSYNC_API_URLS` through `script/generate-worker-types.ts`, add it to Core's `RUNTIME_KEYS`, and validate it in `loadConfig` (HTTPS origins only, no credentials, path, query or fragment, no duplicates, not empty after trimming); verify with deploy config tests covering a valid list, an absent variable and each rejected form, plus `test/script/workerTopology.test.ts`.
- [x] 1.3 Return `endpoints` from `SyncOrchestrator.signToken` and the sync controller while `endpoint` stays `POWERSYNC_SG_API_URL`; verify by extending `test/domain/syncToken.test.ts` for configured and absent lists, and run `pnpm api -- gen:all` and `pnpm api -- test test/script/layerArchitecture.test.ts`.

## 2. Shared race

- [x] 2.1 Add `packages/frontend-utils/src/endpointRace.ts` (exported as `@commons/frontend-utils/endpointRace`) with candidate normalization and `raceEndpoints`: parallel `GET /probes/liveness` with `cache: 'no-store'`, `credentials: 'omit'` and no headers, first 2xx wins, losers aborted, non-2xx and network failures dropped, 10-second deadline, caller signal honored, per-candidate results; verify with Web unit tests using fake timers for win, cancel, failure with status, all-timeout, all-fail, caller abort, single candidate and malformed entries.

## 3. Web client

- [x] 3.1 Parse and cache `endpoints` in `local-first/connector.ts`, treating older cache entries as `[endpoint]`, add `prewarm()` that starts a race from the cached list and call it when the plugin creates the connector, and race inside the shared in-flight credential promise, reusing a pending prewarmed race for one attempt; on no winner throw `{ phase: 'connect', stage: 'endpoint_race' }` without invalidating credentials, and report results through `onEndpointRace` and failures through `onEndpointRaceFailed`; verify with `connector.spec.ts` cases for cached and fetched credentials, a prewarmed race reused by the first attempt and not by the second, concurrent callers sharing one race, an old cache entry, and a failed race that does not call `onCredentialsFailed`.
- [x] 3.2 In the PowerSync plugin, call `prewarm()` after creating the connector, emit one `powersync_endpoint_probe` row per candidate, record a race without a winner once from the SDK's `Sync error` log in the reporting tab as `connect failure` with `stage = 'endpoint_race'` while still driving `stopForFailure`, and add `endpoint_host` to `connect`, `stream` and `powersync_connection_lost` rows; verify with `powersync-reconnect-backoff.spec.ts` cases for the prewarm starting before database construction, probe rows and `endpoint_host`, an abandoned race, a relayed race failure recorded once and backing off 5 s then 10 s, and no record in the tab that ran the race.

## 4. Mobile client

- [x] 4.1 Add `endpoints` to `SyncCredentials`, store the normalized list as `powersync_connect_urls` with the other sync keys, and add a runtime-owned sync selection that holds the latest winner per account and API origin, is read synchronously by `connectAccount`, starts a background race per attempt, awaits a race only without a held winner, discards the winner after a failed attempt, and is cleared on revocation, origin change and stop, keeping the local development endpoint unraced, racing through the runtime's injected fetch, and pass that fetch to the SDK as `remote.fetchImplementation`; verify with selection and runtime tests for a held winner, a background race replacing it, no held winner waiting for a race, a failed attempt discarding it, an account change during a race, and a cache written before this change.
- [x] 4.2 In `data/runtime.ts`, classify `connectAccount` failures by the error's `phase` tag, emit `powersync_endpoint_probe` rows, and add `endpoint_host` to `connect`, `stream` and `connection_lost` rows; verify with `runtime-sync-observability.test.mjs` and `runtime-credentials.test.mjs`, and run `pnpm mobile -- check` and `pnpm mobile -- bundle`.

## 5. Monitor

- [x] 5.1 In `slax-reader-monitor`, extend `powerSyncTelemetry` with the per-host probe and connect queries and render the `同步 CDN` row in `card.js`, including the empty state and the races-with-no-winner count; verify by rendering the card in dry-run mode against the test lake, and check that error counts still exclude `kind = 'telemetry'`.

## 6. Verification and review

- [x] 6.1 Before rollout, run an authenticated `/sync/stream` through each CDN host and hold it past the CDN idle timeout, and confirm `/probes/liveness` is not cached on either host; record the results in `validation.md`.
- [x] 6.2 Exercise the Web client locally against the beta or production API with two candidate origins: confirm the probe rows, `connect` on the winner with `endpoint_host`, a forced failure of one origin selecting the other, and both origins blocked producing one `connect failure` per attempt with 5 s then 10 s backoff; record the results in `validation.md`.
- [ ] 6.3 Exercise the Mobile client on an iOS simulator and an Android emulator against beta with the same three cases, including cold relaunch with a cached list, and check in the native network log whether the stream reuses the probe's connection on iOS and Android; record the results in `validation.md`.
- [ ] 6.4 Run the affected Web, Mobile, API and shared checks and `openspec validate --all --strict`, complete the `REVIEW.md` local pre-push review, and ask the change requester about the Mobile version increment before handoff.
