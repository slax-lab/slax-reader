# Design

## Context

- `/v1/sync/token` returns `{ token, endpoint }`; `endpoint` is `POWERSYNC_SG_API_URL` (`apps/api/src/domain/orchestrator/sync.ts`). Web caches both in `localStorage` (`slax:powersync:creds`) and Mobile caches them in preferences (`powersync_connect_url`, `powersync_token`).
- The SDK owns the sync HTTP request. On Web the production mode is a SharedWorker: `SharedSyncImplementation` builds its own `WebRemote` inside the worker and calls the tab's connector only through `fetchCredentials` (`@powersync/web` 2.7.0). The tab cannot replace that remote or wrap its `fetch`. On Mobile, `@powersync/react-native` 2.3.1 accepts a `remote.fetchImplementation` option, but Web has no equivalent.
- Each attempt's endpoint comes from `fetchCredentials()`. The SDK caches the returned credentials until it invalidates them on a 401 or before expiry, and the client's own reconnect path (`stopForFailure` and `connect` on Web, `stopForStreamFailure`, `noteSyncFailure` and `connectAccount` on Mobile) disconnects and reconnects, which creates a new sync implementation that fetches credentials again.
- The two CDN origins and the current origin all front the same PowerSync service, so bucket state and checkpoints are identical and a client can switch between them across attempts without a resync. Probed on 2026-12-07: `/probes/liveness` returns 200 on both CDN hosts, CloudFront reports `x-cache: Miss` and Cloudflare `cf-cache-status: DYNAMIC`, CORS allows `*` for GET/POST with `Authorization`, and an invalid JWT returns the same `PSYNC_S2101` from all three hosts.
- Telemetry goes through the shared collector `telemetry(event, properties, label)` into `client_errors.errors`, limited to 100 pending and 1000 per session (`packages/frontend-utils/src/errorLog.ts`).

## Goals / Non-Goals

**Goals:** one race implementation shared by Web and Mobile; selection that works in every Web worker mode without SDK changes; no extra token requests; measurements that can be joined to connect and stream outcomes per host.

**Non-Goals:** per-request failover inside an established stream; probing while a stream is healthy; persisting a preferred endpoint across sessions.

## Decisions

### Race liveness probes inside `fetchCredentials`, not full sync streams

The race runs in the connector's `fetchCredentials`, after the token is known and before credentials are returned to the SDK. Every SDK mode (SharedWorker, dedicated worker, main thread, React Native) asks the connector for credentials, so this one seam covers all of them without replacing the SDK's worker, remote or `fetch`. Only the winner ever receives `/sync/stream`, the request that carries the client's bucket positions and makes the service start reading and sending data. Losers see only an unauthenticated liveness GET, so they never open a sync session.

Alternatives considered:

- Racing `/sync/stream` itself, in parallel or staggered. The service starts a sync session on every request it receives, because the request body is the full sync request with the client's `buckets[].after` positions. A loser would therefore open a session and may read a batch before it is aborted. On Web this would also need a custom sync worker entry to wrap the worker's global `fetch`.
- Racing WebSocket connections and sending `requestStream` only on the winner. This avoids loser sessions, but it moves both platforms from HTTP to RSocket streaming and changes failure logging, keepalive and monitoring.
- A native connection-pool race on Mobile. It measures connection setup more precisely, but it adds native modules on both platforms for a ranking the probe already provides.

### Web races during local startup and warms the connection the SDK reuses

The probe costs one round trip, so it must not sit on the critical path. It needs no token, so it can start before credentials exist. The Web connector exposes `prewarm()`. It starts a race from the cached candidate list, or does nothing when no list is cached, and the next `fetchCredentials` awaits that race in parallel with any token request instead of starting another. A race result serves one connection attempt; a later attempt races again. The plugin calls `prewarm()` right after it creates the connector, before the local database initializes. Only the first connection after sign-in, which has no cached list yet, races after the token response.

Measurements on 2026-12-07 in Chrome 158, each in a fresh isolated browser context with 500 ms of simulated database initialization (single samples, recorded to rank the options, not as benchmarks):

- Race in the page during initialization, then `/sync/stream` from a SharedWorker to the winner: race 450 ms (hidden by initialization), POST 342 ms, 843 ms total.
- No race, cold POST from the SharedWorker to the CloudFront host: 556 ms POST, 1057 ms total. To the Cloudflare host: 824 ms POST, 1326 ms total.
- A race run after initialization instead of during it: 922 ms total on a cold connection, and slower than a direct POST on a warm one (524 ms versus 345 to 454 ms).

The page and its SharedWorker share the browser's connection pool: after the page requested a host, the worker's first request to it reused the connection (`connect` 0 ms, `h2`). The probe therefore warms the same pool the SDK's request then uses. The probe is a CORS simple GET without a preflight; the stream's preflight to the winner runs at most once per hour (`access-control-max-age: 3600`) on the already open connection.

### Mobile holds the winner and refreshes it in the background

Mobile startup has no network wait to hide a race behind. `enter(session)` runs after the database opens, and `connectAccount` then waits for library presentation and credential readiness, which usually need no network when the token is cached. A race on that path adds a full round trip (600 to 750 ms in the measurements below). Mobile therefore holds the runtime's sync selection itself. The sync connector keeps the latest winner for the current account and API origin. `prepareConnection` returns it without waiting and starts a background race whose winner the next attempt uses. Only an attempt without a held winner awaits a race. A failed connection attempt or stream failure discards the held winner, so the next attempt races before connecting. Account revocation, API origin change, pause and `stop()` abort a pending race; revocation and invalidation also clear the held winner. The attempt's endpoint stays fixed until the next attempt, so a credential refresh inside an attempt does not move the stream to a newer winner.

The race uses the runtime's injected fetch (`expo/fetch` in production), the same native client the SDK's default fetch implementation uses for the stream. `expo/fetch` holds one OkHttp client per process on Android, deriving each request's client with `newBuilder()`, which shares the connection pool, and one `URLSession` on iOS. Measured on 2026-12-07 with the same native stacks on this machine (single samples): the iOS `URLSession` race selected the Cloudflare host in 615 ms and the following POST reported `isReusedConnection = true`, `h2`, 246 ms. OkHttp 4.9.2, the version React Native 0.88 pins, with per-request `newBuilder()` clients, selected the CloudFront host in 742 ms and the POST reused the same connection id, `h2`, 183 ms. Device and cellular behavior is verified in task 6.3.

The runtime also passes its own fetch implementation to the SDK (`remote.fetchImplementation` with `supportsStreams: true`, running the runtime's injected fetch). The SDK's default resolves the same `expo/fetch`, but owning it guarantees that the race and the stream share one client and removes the SDK's silent fallback to WebSocket when `expo/fetch` cannot be resolved. The selection lives in the sync connector, which already owns the credential generation, pause and invalidation for the account, so revocation, account change and pause abort a pending race without new call sites.

The selection is a winner per account and origin, not persisted across launches: the first attempt after a cold launch holds no winner, so it waits for a race before connecting, even when the cached credentials already name an endpoint. Later attempts connect to the held winner while a background race refreshes it.

### One shared pure function

`packages/frontend-utils/src/endpointRace.ts` exports `raceEndpoints({ candidates, fetch, timeoutMs, signal, now })` and returns `{ id, winner?, probes: { endpoint, position, result, durationMs?, status? }[], aborted? }`, where `aborted` marks a race the caller abandoned, whose probes are not observations. It never throws for probe outcomes, aborts losers through one `AbortController` per candidate, links them to the caller's `signal`, and uses only `fetch` and `AbortController`, so Web passes the browser `fetch` and Mobile passes `expo/fetch`. It is exported as `@commons/frontend-utils/endpointRace`. Probes use `cache: 'no-store'`, `credentials: 'omit'` and no headers. A plain `GET` with no custom headers is a CORS simple request, so it needs no preflight.

### Parsing and cache

The API returns `endpoints` as an array. Both clients normalize it as the spec states. Web stores `endpoints` beside `token` and `endpoint` in its credential cache. A cache entry without `endpoints`, written by an older release, is treated as `[endpoint]`, so an upgrade causes no extra token request; the next fetched token brings the list. Mobile stores the list as a `string[]` preference (`powersync_connect_urls`), cleared and accepted together with the other sync keys in the existing `preferences.update` blocks.

The connector races once per connection attempt, using a prewarmed race when one is pending, whether the credentials came from the cache or the API. When the token must be fetched, the race runs alongside it from the cached list, and from the fresh list only when nothing was cached. The token's 24-hour lifetime and the 5-minute refresh margin are unchanged. On Web the in-flight de-duplication covers the token fetch and the race together, so concurrent SDK callers share one race and one set of probe rows.

### Failure classification and backoff

When the race has no winner, `fetchCredentials` throws an error tagged `{ phase: 'connect', stage: 'endpoint_race' }`. Credentials are not invalidated, so the next attempt reuses the token.

- Web: the error reaches the SDK's sync loop and is logged as `Sync error`. With the shared worker, the tab that runs `fetchCredentials` (the newest port) is often not the tab that holds the worker-log reporter lock (the oldest), so a failure recorded where the race ran would be recorded again by the reporter. The error's `name` (`PowerSyncEndpointRaceError`) survives the worker's relay (`serializeErrorForRelay` keeps `name` and `message`), so the plugin logger records it: one `powersync` error and one `connect failure` with `stage = 'endpoint_race'`, in the reporting tab only, and still counts the failure and calls `stopForFailure`, which schedules the backoff. The connector's `onEndpointRaceFailed` only clears the tab's selected host. `onCredentialsFailed` does not fire for this error.
- Mobile: only an attempt without a held winner awaits the race, in `connectAccount` before `opened.connect`, so the failure surfaces in `connectAccount`'s catch. That catch currently records `token`. It changes to classify by the error's `phase` tag, so the failure becomes `connect` with `stage = 'endpoint_race'`, and it already calls `noteSyncFailure`. The SDK's own `fetchCredentials` call for that attempt takes the existing initial-cache path and returns the selected endpoint without a second race. A race that fails later inside the SDK, when the SDK refreshes credentials on its own, goes through the logger path, which already respects the `phase` tag on Mobile.

The 10-second deadline is the race's own limit, well under the SDK's 30-second connect timeout. Setting it lower would turn slow but working paths into failures.

### Telemetry shape

`powersync_endpoint_probe` uses label `<result>`, for example `powersync_endpoint_probe win`. Properties are `race_id`, `endpoint_host`, `candidate_count`, `position`, `result`, `duration_ms` when the result is `win` or `failure`, and `status` when a failure has a response. One race over two candidates adds 2 rows. At a realistic rate of one race per page load or reconnect, this stays far below the 1000-row session cap. A client stuck in backoff for an hour adds at most about 60 rows. The selected host is kept in the plugin and runtime state (Web `syncHost`, Mobile `syncHost`, both already present) and added as `endpoint_host` to `connect`, `stream` and `connection_lost` rows. The existing `net` timing context keeps working for the selected host.

Telemetry is emitted only where an account session is observable. On Web that is the top-level tab, because the Extension bridge frame is excluded today. The shared worker calls `fetchCredentials` in the last connected tab, so with several tabs open one tab records the probe rows and tags its connection rows with `endpoint_host`; another tab keeps the host it last selected itself, or none. A prewarmed race that no attempt uses (the token's list changed, or it is older than 30 s) still reports its probes; its rows rank the paths but have no matching `connect` row.

### Server configuration

`POWERSYNC_API_URLS` is an optional comma-separated variable, read only in `SyncOrchestrator.signToken`. It is declared optional in the generated Worker types, added to Core's `RUNTIME_KEYS`, and validated in `loadConfig` with the rules in the authentication delta. Without the variable, `endpoints` is `[POWERSYNC_SG_API_URL]`. `endpoint` stays `POWERSYNC_SG_API_URL` in every environment, so a released client never sees a new host until the list is read by new code.

### Monitor

`powerSyncTelemetry` in `slax-reader-monitor/monitor/sources.js` gains two queries over the same 24-hour window. The first groups `powersync_endpoint_probe` rows by `endpoint_host` and `result` and computes P50 and P90 of `duration_ms` for `win` rows. The second groups `connect success` rows by `endpoint_host`. Races with no winner are counted as distinct `race_id` values that have no `win` row. `card.js` renders a `同步 CDN` row under `同步链路`: one line per host, `aws 62% · 胜出 P50 310ms / P90 900ms · 连接 P90 1.4s · 失败 2 超时 1`, plus `无可用 3 次`. Host labels are the first label after `slax-reader-powersync-` and before `-api`. The row is informational: it is colored only when races with no winner exceed 5 % of races with at least `PS_TELEMETRY_MIN_ATTEMPTS` races, matching the existing row's minimum.

## Risks / Trade-offs

- [The liveness probe passes but `/sync/stream` on that CDN fails, for example from a buffering or timeout rule.] → The stream failure triggers the existing backoff, and the next attempt races again. `connect` and `stream` rows carry `endpoint_host`, so a CDN that wins probes but loses streams is visible in the monitor. Before rollout, verify a real authenticated stream through each CDN, including a stream held open past each CDN's idle timeout.
- [CloudFront can cache `/probes/liveness` if a cache behavior changes.] → Probes send `cache: 'no-store'`, and the operator keeps caching disabled on that path. A cached answer would only make the race less informative; it cannot select an endpoint that serves different data.
- [Two extra small requests before each connection.] → The probes are unauthenticated GETs of about 80 bytes. Losers are aborted as soon as a winner answers, so connect latency is close to the fastest path.
- [The probe pre-warms one connection while the SDK opens another.] → On the same origin the browser and the native stack reuse the warmed connection when they can, and the measurement still ranks the paths.
- [The CDN hosts do not expose `cf-ray` and do not send `Timing-Allow-Origin`.] → Web probe and stream failures on those hosts have no Ray ID and no Resource Timing breakdown. This is an operator follow-up and does not block the change.

## Migration Plan

1. Merge the private configuration change that adds `POWERSYNC_API_URLS` for beta and prod. It takes effect at the next API deployment.
2. Deploy the API. Released clients keep using `endpoint`.
3. Ship Web, then Mobile. Clients read `endpoints` when present and race.
4. Ship the monitor row before or with the Web deploy, so the first races are visible.

Rollback: removing `POWERSYNC_API_URLS` from the configuration and redeploying the API makes `endpoints` a single entry. Clients then stop racing at their next token fetch, or immediately for cached Web credentials whose list was the single entry. A client holding a cached list keeps racing until that token is refreshed (at most 24 hours), which is safe because every listed origin serves the same data.

## Open Questions

- Whether dev gets a second endpoint for end-to-end testing. It does not change the design. Without one, dev runs the single-candidate path, and racing is exercised against the beta configuration and with a local two-origin setup.
