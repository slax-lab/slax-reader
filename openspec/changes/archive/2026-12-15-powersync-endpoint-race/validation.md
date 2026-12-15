# Validation

## Requested outcome

| Outcome | Result | Limits |
| --- | --- | --- |
| `/v1/sync/token` adds an endpoint list; released clients keep `endpoint` | verified (unit) | Not deployed: production returned `{token, endpoint}` on 2026-12-07, so the production runs below supplied `endpoints` client-side |
| Both CDN front doors serve the same PowerSync service and hold a stream | verified (production) | One account, one location (Taipei edge POPs) |
| Web races the CDN endpoints, uses the first to answer, cancels the rest, backs off when none answers | verified (production build, production API and sync service, real account) | Served by a local static server, not Cloudflare Pages |
| Mobile owns the sync client, connects to the held winner and refreshes it in the background | verified on Android (Pixel 9 Pro Fold, Android 17, production) and an iOS 27.2 simulator (Release build 1.0.38 (813), production) | On the Android device, reuse of the probe's connection by the stream could not be observed because the phone's traffic goes through an HTTP proxy; on iOS the stream reused the winning probe's connection in every launch |
| Each race is reported and shown in the monitor | verified (production lake) | Web rows were re-sent as probe rows; the Android device's rows reached the live card through the production Mobile ingest path |
| Configuration in `slax-reader-config` | verified (the deploy loader `readConfig` accepts `prod`, `beta`, `main` with both CDN hosts and `dev` without the variable) | Local branch `chore/powersync-cdn-endpoints` (087f821), not pushed |

## Production run (2026-12-07, account 18233)

The change requester supplied a production login token. It and the derived sync token were kept in a mode-700 directory under `/tmp`, never written to the repository, logs or this file, and deleted after the run. Nothing was uploaded or changed in the account.

- Same service behind every front door: an authenticated `POST /sync/stream` (NDJSON, empty bucket state) through `slax-reader-powersync-aws-api`, `-cf-api` and `-sg-api` each returned 200 and the same first checkpoint for the same moment: 6 buckets, summed checksum 473945329, 3,049,223 bytes. First checkpoint after 481 ms (aws), 551 ms (cf), 428 ms (sg).
- Long-lived streams: each stream was held 150 s and ended only when the client closed it; 7 `token_expires_in` keepalives arrived on each, so neither CDN buffered or cut the response. CloudFront answered `x-cache: Miss`, Cloudflare `cf-cache-status: DYNAMIC`. (A first concurrent attempt through CloudFront from Node failed after 5 s at the local proxy; curl and the repeat Node run both succeeded.)
- Web client: the worktree's Web app built with the production profile and production public configuration (`DWEB_API_BASE_URL=https://api-reader.slax.com`), served on `http://localhost:3100`, opened in an isolated Chrome 158 context with the account's login cookie and its cached sync credentials carrying `endpoints = [aws, cf]` (the shape the deployed API will return).
  - Startup: both liveness probes started 79 ms after document start, before the database finished initializing; aws won in 164 ms and the cf probe was aborted. The local database reported `connected`, `hasSynced`, 700 bookmarks, 6 buckets with `last_op` advancing, no pending uploads, and the bookmark list rendered from it.
  - Only the winner is contacted: the PowerSync host's nginx log for these sessions shows 8 `POST /sync/stream`, 5 through CloudFront and 3 through Cloudflare, matching exactly the 5 aws and 3 cf race winners; the losing front door of each race logged only `GET /probes/liveness`. The PowerSync API log shows each stream as `Sync stream started` for this user and ending with `client closing stream` on page unload.
  - One endpoint down (`https://127.0.0.1:9` in place of aws): its probe failed in 1–4 ms, cf won (262 ms and 305 ms in two runs), and nginx logged the stream through Cloudflare.
  - Both down: each attempt recorded one `connect failure` with `stage = endpoint_race`, joined by `error_fingerprint` to one `powersync` error (`PowerSyncEndpointRaceError`); attempts ran 5.2 s, 10 s, 20 s, 40 s and 80 s apart; the 700 local bookmarks stayed readable and the cached credentials stayed. After the list was restored, the next scheduled attempt raced the real hosts, aws won, and the stream reconnected and synced.
  - Reported rows, captured from the client's own ingest requests (the production stream rejects the `localhost` origin by CORS, as designed): `powersync_endpoint_probe` `win`/`cancelled`/`failure` with `race_id`, host only, `candidate_count`, `position`, `duration_ms` for wins and failures; `connect`, `stream` and `powersync_connection_lost` rows carry `endpoint_host`. No token, URL or response body appeared in any row.
  - One page reload during the run came from a chunk that failed to load through the local static server (`ERR_CONNECTION_RESET` from Python's server, recorded as a `vue` error); no endpoint-selection code navigates.
- Mobile connector: the real `apps/mobile/src/data/connector.ts` with the real `SessionController` and `PreferenceStore`, the production `/v1/sync/token` and the two CDN hosts, probing with Node's fetch:
  - First attempt (no held winner) waited 1089 ms for the token and the race; aws won in 383 ms; a stream on it returned the same 6 buckets and checksum and completed in 704 ms.
  - The next attempt used the held winner after 6 ms with no token request; its background race picked cf (443 ms), which the following attempt used immediately. `rejectEndpoint()` for aws left the newer cf winner in place.
  - One endpoint down: cf selected. Both down: `PowerSyncEndpointRaceError` (`phase = connect`, `stage = endpoint_race`) after 328 ms, credentials kept.
- Android device: release build 1.0.37 (812), arm64-v8a, from this branch, signed with the same debug key as the build already on the phone (installed with `adb install -r`, so local data and the signed-in session stayed). For the run only, two lines (removed again before any commit) added `endpoints = [aws, cf]` to the production token response and to the credentials the previous build had cached, because production does not return the list yet.
  - First connection after launch (no held winner): the race chose aws in 510 ms (cf cancelled) and the stream connected 573 ms later and downloaded (`connection_kind` `initial`). The PowerSync host logged both liveness probes from the phone (`okhttp`) through CloudFront and Cloudflare, then the stream through CloudFront only (521,584 bytes, closed when the app went to the background).
  - Two foreground returns: each connection went to the held aws winner at once while its background race ran; the connects took 972 ms and 842 ms measured from the attempt start, while the races finished after 787 ms and 639 ms, so the connection did not wait for them. Both streams went through CloudFront; Cloudflare saw only liveness probes. No crash or JavaScript error in logcat.
  - The phone's own rows reached the production lake through the Mobile ingest path, and the unmodified production `powerSyncTelemetry` query plus `endpointTier` rendered `同步 CDN`: aws 100 % of 3 races, win P50 639 ms / P90 787 ms, connect P90 972 ms, cf 3 cancelled, `无可用端点 0/3`.
  - Afterwards a build of this branch without the test lines replaced it. Its cached credentials still hold the list written by the test build, so the phone keeps racing aws and cf until its sync token is next fetched (within 24 hours), then returns to the single endpoint until the API ships the list. Downgrading to 1.0.36 (811) is not possible without uninstalling.
- Monitor: the 38 captured rows (all but one unrelated `vue` row) were re-sent to the production client stream with `properties.probe = true` and the page address `https://r.slax.com/bookmarks`, so the card, error counts and alerts keep excluding them. The new `powerSyncTelemetry` queries, run in the production monitor container with only the probe filter inverted and limited to the five test sessions, returned 8 races, 4 without a winner, cf 2 wins (P50 284 ms, P90 305 ms, connect P90 728 ms), aws 2 wins (P50 149 ms, P90 155 ms, connect P90 489 ms) and 10 failures on `127.0.0.1`, matching the captured rows. `endpointTier` rendered `同步 CDN` with those values and `无可用端点 4/8`. The unmodified production query still returned 0 races afterwards, and the monitor posted no alert.


## Real browser (Chrome 158, 2026-12-07)

A local page bundled the real `apps/web/app/local-first/connector.ts` and `packages/frontend-utils/src/endpointRace.ts` with esbuild; only `@powersync/web` was replaced by a stub exporting `UpdateType`. Each scenario ran in a fresh isolated browser context against the production CDN hosts `slax-reader-powersync-aws-api.slax.com` and `slax-reader-powersync-cf-api.slax.com`. A SharedWorker on the same origin sent `POST /sync/stream` with a synthetic token, standing in for the SDK's sync worker.

- Prewarm overlaps startup: `prewarm()` started both liveness probes 5 ms after the connector was created. After 500 ms of simulated database initialization, `fetchCredentials` waited 54 ms in one run (aws won at 556 ms) and 236 ms in another (cf won at 739 ms), the remaining time of the same race, without a second race or a token request.
- Only the winner is contacted: DevTools showed the two liveness GETs (the loser `net::ERR_ABORTED`), no `Authorization` header on either, and the worker's Resource Timing listed exactly one `/sync/stream`, on the winning host (`401`, the synthetic token, 376 ms).
- One endpoint down: with `https://127.0.0.1:9` as the first candidate, its probe ended as `failure` and the Cloudflare host was selected.
- Both down: `fetchCredentials` rejected with `PowerSyncEndpointRaceError`, `phase = connect`, `stage = endpoint_race`; only `onEndpointRaceFailed` fired (not `onCredentialsFailed`), and the cached credentials stayed.

Earlier exploration on the same machine (single samples, design.md): the page and its SharedWorker share the connection pool; Mobile's native stacks reuse the probe's connection (iOS `URLSession` `isReusedConnection = true`; OkHttp 4.9.2 same connection id).

## iOS simulator run (2026-12-08, account 18233)

Release simulator build of `0e53da21`, 1.0.38 (813), on a dedicated iPhone 17 Pro simulator (iOS 27.2) created for the run and deleted afterwards. Substituted states, none committed:

- The two test-only lines used for the Android device supplied `endpoints = [aws, cf]`, because production does not return the list yet.
- The unsigned build was re-signed ad hoc with only the App Group entitlement, because the app keeps its preferences in the App Group container. The full app entitlements (Sign in with Apple, associated domains) make the simulator refuse an ad hoc signature (`OS_REASON_EXEC`).
- The session was seeded into the App Group preferences with the production login token the change requester supplied. Simulator traffic went through the Mac's HTTP proxy.

Every outcome below was read back from the production lake (`client_errors.errors`, `app = 'ios'`):

- First launch after sign-in, no cached sync credentials: token from the API (491 ms); race won by cf at 760 ms with aws `cancelled`; the SDK's credential call took the cache; `connect success` (906 ms, `initial`) and `stream success` on cf; the Library synced.
- Return to the foreground: the attempt connected to the held winner while the background race ran (cf won at 367 ms, aws cancelled); `connect success` on cf (390 ms, `reconnect`).
- Cold relaunch with cached credentials and list: the attempt waited for a race (aws won at 581 ms), then `connect success` on aws (236 ms, `initial`).
- One endpoint down (`https://127.0.0.1:9` and cf in the cached list): the first probe ended as `failure` after 145 ms, cf won at 851 ms, `connect success` on cf.
- Both endpoints down (`127.0.0.1:9` and `:10`): each attempt recorded two `failure` probes and one `connect failure` with `stage = endpoint_race` and no `endpoint_host`, at +5 s, +10 s and +20 s. Every retry read the sync token from the cache (`credential_source = cache`) and requested none from the API; the cached token and list were unchanged afterwards, and the Library stayed readable. Restoring `[aws, cf]` reconnected on the next launch (cf won at 1463 ms, `connect success` on cf).
- Connection reuse, from CFNetwork task logs (`CFNETWORK_DIAGNOSTICS=3`): in all five launches the `POST /sync/stream` task logged `now using Connection N` with the same `N` as the winning probe (Connection 4 for cf, Connection 3 for aws). On the first launch that connection was opened by the probe (connect 401 ms, TLS 305 ms); on the foreground return, the probe and the stream both reused the still-open connection.

## Automated checks

Final runs on the implementation rebased onto `origin/dev` `fb5bbc91` (the commit was then amended only to record these results):

- API: `pnpm api -- test` 294 files, 4741 passed, 171 skipped.
- Web: `vitest run` 286 files, 3564 passed, 3 skipped; `vue-tsc --noEmit -p .nuxt/tsconfig.app.json` passed.
- Mobile: `pnpm mobile -- check` 1436 tests, 1433 passed, 0 failed, 3 skipped.
- `openspec validate --all --strict`: 220 passed, 0 failed. `git diff --check` clean.

Focused runs during implementation:

- API: `test/domain/syncToken.test.ts` and `test/script/deployPaths.test.ts` 38 passed; `layerArchitecture` 45 and `workerTopology` 13 passed. `pnpm api -- gen:all` ran with placeholder database URLs (no `.env` file) and changed only `worker-configuration.d.ts` (`POWERSYNC_API_URLS?: string`).
- Shared: `apps/web/tests/unit/utils/endpointRace.spec.ts` 9 passed.
- Web: `local-first`, `plugins`, `utils` and `useAuth` 71 files, 962 passed, 2 skipped after the review fixes.
- Mobile: `pnpm mobile -- check` 1436 tests, 1433 passed, 0 failed, 3 skipped, including the new `tests/data/endpoint-selection.test.ts` (10) and the endpoint cases in `runtime-sync-observability.test.mjs` (17 total); `pnpm run typecheck` passed.
- Monitor: `node --check` on `sources.js` and `card.js`; the new `powerSyncTelemetry` queries ran inside the running production monitor container on `clawdbot-node2` through stdin (nothing written to the container) and returned `{races: 0, unanswered: 0, hosts: []}`.

## Local review

The `REVIEW.md` passes ran on the diff before the rebase. No Important Bugs or Security findings. Important Compliance findings and their resolution:

- A Web race without a winner was recorded twice with several tabs, because the tab that runs `fetchCredentials` (newest port) is usually not the worker-log reporter (oldest tab). It is now recorded once, from the relayed SDK log, whose error name survives the worker; covered by a test with a relayed error and one asserting the racing tab records nothing.
- A Mobile background race without a winner kept the dead winner for the next attempt. It now clears it, and the next attempt waits for a race; the test asserts that.
- `validation.md` had placeholders; filled above.

Nits addressed: `syncHost` is cleared on account reset; a Web race is bound to the sync token's account (`sub`), so a race finishing after an account switch is neither reported nor reused; task 3.2 and the spec scenario for account changes now say what each client verifies. Nits left: a prewarmed race that no attempt uses still reports its probes (documented in design.md), and `POWERSYNC_API_URLS` is validated in top-level `[vars]` only, which is where the private configuration sets it.

## Pull request review

The automated review of `4782ee89` reported no Important findings and three Nits, all addressed in a follow-up commit:

- `POWERSYNC_API_URLS` must be a TOML string. A TOML array passed validation through `String(...)` and would have made every `/v1/sync/token` request fail when `signToken` called `.split`. Covered by a new `deployPaths` case.
- Mobile holds its winner per account and API origin instead of per candidate list, so a token refresh that changes the list keeps a winner that is still listed and connects without waiting. Covered by a new `endpoint-selection` case, which fails on the previous code.
- `design.md` names the race result's fields as `endpointRace.ts` does.

Runs after the fixes: `test/script/deployPaths.test.ts` and `test/domain/syncToken.test.ts` 39 passed; `tests/data/endpoint-selection.test.ts` 11 passed; `pnpm mobile -- check` 1437 tests, 1434 passed, 0 failed, 3 skipped; Mobile and API `typecheck` passed; Prettier and ESLint clean on the API files; `openspec validate --all --strict` 220 passed.

The review of `7afff964` reported one Important finding, also fixed in a follow-up commit:

- A Mobile race without a winner left the connector's cache flag cleared, so every backoff retry requested a new `/v1/sync/token` and briefly dropped the cached sync keys, contrary to design.md ("the next attempt reuses the token"). The flag is now restored when a race has no winner. `endpoint-selection` asserts that two failed attempts and a recovery issue one token request; a runtime case in `runtime-sync-observability` asserts that a retry after a stream failure and a failed race sends no token request. Both fail on the previous code.

Its Nit and the two Nits of the `c0ed22f6` review concern the host on race-failure rows: such a row could carry the host of an earlier selection (Mobile from the second attempt and after an account change; Web in a reporting tab that had selected a host before). Both clients now clear the selected host on a race without a winner, and Mobile also on account revocation; a Web case and the runtime case above assert that the row has no `endpoint_host`, and both fail on the previous code.

Runs after these fixes: `endpoint-selection` and `runtime-sync-observability` 29 passed; Web `local-first`, `plugins` and `utils` 70 files, 924 passed, 2 skipped; `pnpm mobile -- check` 1438 tests, 1434 passed, 3 skipped, 1 failed: `native/share/tests/android-transport.test.cjs`, a deadline test this branch does not touch, which ran alongside the Web suite and passed in two separate runs afterwards. Mobile `typecheck` passed; ESLint clean on the Web plugin.

The review of `37cf7db5` reported no Important findings and two Nits, fixed in a follow-up commit: the Mobile SDK-log path now also clears the selected host when it records a race without a winner (new `runtime-sync-observability` case with an SDK-relayed race error, which fails on the previous code), and design.md now states that the first Mobile attempt after a cold launch waits for a race, as the code and the Android run do. After the fix: `pnpm mobile -- check` 1439 tests, 1436 passed, 0 failed, 3 skipped; Mobile `typecheck` passed.

The review of `e4a325f7` reported no Important findings and three Nits, addressed in a follow-up commit: the comment lines this change adds or edits in `apps/web/app/local-first/connector.ts` are now English; `endpointCandidates` keeps only origins (no path, query or fragment), matching the deploy validation, with a new case in `endpointRace.spec.ts`; and the `powersync-endpoint-selection` delta now states the Web multi-tab limit that design.md already documented (only the tab whose connector the shared worker asked is guaranteed to tag its connection rows with `endpoint_host`). The import order this change introduced in `connector.ts` is fixed. After the fix: Web `endpointRace`, `local-first` and `plugins` 25 files, 312 passed, 2 skipped; Mobile `endpoint-selection` and `runtime-sync-observability` 30 passed; Mobile `typecheck` passed; ESLint clean on the touched Web files; `openspec validate powersync-endpoint-race --strict` passed.

The review of `c4d48f10` reported no Important findings and three Nits, addressed in a follow-up commit: Mobile no longer records a network diagnostic for the API host when a race without a winner leaves no selected sync host (new `runtime-sync-observability` case over four such races, which fails on the previous code); the Web `select` returns the single candidate directly instead of reaching the race-failure path with no race; and the delta states the 30-second, same-list, same-account bound on reusing a prewarmed race. After the fix: Mobile `endpoint-selection` and `runtime-sync-observability` 31 passed; `pnpm mobile -- check` 1440 tests, 1436 passed, 3 skipped, 1 failed (`native/share/tests/android-transport.test.cjs`, untouched by this branch, which passed when rerun on its own); Web `endpointRace`, `local-first` and `plugins` 312 passed, 2 skipped; `vue-tsc`, Mobile `typecheck` and ESLint passed; `openspec validate --all --strict` 220 passed.

## Mobile version

On 2026-12-08 the change requester approved the Mobile version increment: `apps/mobile/package.json` is `1.0.38 (813)` with `previousBuildNumber: 812` (the build on `dev`). `pnpm mobile -- prebuild` regenerated the Android, iOS main/share and runtime metadata; the native diff contains only the version lines, as in the 1.0.37 (812) bump. The run used the operator's iOS Firebase configuration by path, matching the committed iOS project, and no Android Firebase configuration, matching the committed Android project. The copied configuration files are gitignored and were deleted afterwards.

## Gaps

- The API's `endpoints` field was exercised by unit tests only; the production runs supplied the list client-side because the API is not deployed yet.
- iOS: run on a simulator, not on a physical iPhone; iOS 16/17 devices and cellular networks were not tested.
- Android connection reuse: the phone routes through an HTTP proxy on this Mac whose connection list needs root, so whether the stream reused the probe's TLS connection was not observed on the device; the same OkHttp pattern reused the connection in the desktop check above. Cellular networks were not tested.
- The two CDN hosts expose neither `cf-ray` nor `Timing-Allow-Origin`; Web failures on them carry no Ray ID or Resource Timing breakdown. Operator follow-up.
