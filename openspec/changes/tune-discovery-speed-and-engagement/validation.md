# Validation

Verification ran on December 10, 2026 in a local worktree on branch `feat/discovery-speed-analytics`, cut from `origin/dev` at `cdb1371a`.

## Requested outcomes

| Outcome | Result | Limits |
| --- | --- | --- |
| Signed-in requests reuse the shared Collection pool instead of querying the members | verified | Local API against remote Upstash; production latency not measured yet |
| Anonymous `/discovery` HTML is served from the edge cache | verified | Local workerd cache through `wrangler pages dev`, not the Cloudflare edge |
| Environments no longer share Discover cache entries | verified | Remote `RUN_TYPE` values read from the Worker settings; keys checked in code and tests |
| Visits, section views, scrolling, strip swipes, article and Collection opens, filter use and suggestion actions are recorded | verified | Requests read in the browser; warehouse records not read |
| Saves can be attributed to Discover | verified | `bookmark_opened` carries `opened_from=discovery`; saves on that page join through it, the save events themselves are unchanged |
| Sign-ins started on Discover carry a Discover source | partial | Modal view and subscribe and sign-in clicks verified in the browser; the server `user_created` and `user_logged_in` facts went to the configured remote pipeline and were checked only by unit tests; Google redirect not exercised |
| Personal ranking over the shared pool | partial | Unit tests only; neither local account has saved articles, so no local page was personalized |

## Automated checks

| Command | Result |
| --- | --- |
| `pnpm api -- typecheck` (includes the contracts typecheck) | passed |
| `pnpm api -- lint` | 0 errors; 317 existing warnings |
| `pnpm api -- test` | 298 files passed, 21 skipped; 4,821 tests passed, 171 skipped |
| `pnpm api -- test test/script/layerArchitecture.test.ts test/script/workerTopology.test.ts test/script/release.test.ts test/script/syncSecrets.test.ts` | 4 files, 80 tests passed |
| `pnpm --filter @apps/slax-reader-dweb typecheck` | passed |
| `pnpm web -- test` | 295 files passed, 1 skipped; 3,648 tests passed, 3 skipped |
| `npx eslint` on the 23 Web files this branch adds or changes | 0 new problems; the import-order error in `app/pages/b/[id].vue` and two `any` warnings in `GoogleLoginButton.spec.ts` exist on `origin/dev` |
| `pnpm exec openspec validate --all --strict` | 227 passed, 0 failed |

The pull request review found that `user_logged_in` dropped a Discover attribution: `UserService.trackLogin` passed on only the Collection and snapshot shapes for returning accounts. It now passes the Discover shape too, and `collectionAuthAttribution.test.ts` covers both `user_created` and `user_logged_in`.

One failure from an earlier run was resolved: `test/script/workerTopology.test.ts` failed because the AI Worker now reads `RUN_TYPE` for its cache keys. The key was added to `RUNTIME_KEYS.ai`. The test, beta and production AI Workers already hold it as a plain variable (`dev`, `beta` and `prod`), read from their Cloudflare settings, so the release precondition is already met and `Server-Timing` stays off in production.

New or extended tests:

- API: the shared pool, the signed-in path that reads the pool, subscriptions and preferences concurrently, environment-specific keys, stale-while-refresh with the refresh lock and `Server-Timing` in `contentRecommendationController.test.ts`; the pool split in `collectionDiscovery.test.ts`; vector round trips in `discoveryRanking.test.ts`; the Discover attribution parser in `authAttribution.test.ts` and its `user_created` fact in `collectionAuthAttribution.test.ts`.
- Web: every engagement event, the entry hints and the sign-in sources in `tests/unit/pages/discovery.spec.ts`; `tests/unit/utils/discoveryAnalytics.spec.ts`; the HTML cache key, store and bypass in `tests/unit/server/discoveryCache.spec.ts`; forwarded timing in `tests/unit/server/discovery.spec.ts`; the Discover shape in the auth page, login modal, Google button and subscribe button specs.

## Running environment

- API: `pnpm api -- dev` with a git-ignored copy of the local configuration that lists the 44 local publisher accounts in `[env.dev.vars]`. PostgreSQL in local Docker holds the 44 production publisher Collections imported earlier. Upstash Redis and Vectorize are the remote resources the local configuration names. The local cache key is `dev:development`, distinct from the test environment's `dev:prod`.
- Web: a production build served by `wrangler pages dev` on port 3100 with `--service BACKEND=reader-backend-dev#ContentEntry --r2 OSS=slax-reader-backend`, so the Cache API is workerd's. Port 3000 was taken by an unrelated project.
- Accounts: `discovery-speed@internal.invalid` (created during this run with a Discover attribution) and `discovery-reader@internal.invalid`, both through email-code sign-in.
- Browser: Chrome through DevTools in an isolated context, then a headless Chrome launched by `playwright-core` after the DevTools session stopped responding. Event requests to `/events` were read from the browser, not from the warehouse.

### API

| Step | Result |
| --- | --- |
| Anonymous request with no copy | `discovery_cache;desc=miss`, 621 ms, built synchronously |
| Anonymous requests within 10 minutes | `desc=hit`, `discovery_page` 94–530 ms (remote Upstash from Shanghai), same `generated_at` |
| First anonymous request after 10 minutes | `desc=stale` with the old copy; the next request 4 s later returned the rebuilt copy: 44 Collections, 24 articles |
| Signed-in request | `discovery_pool`, `discovery_subscriptions` and `discovery_preference` overlap; total 415–1,299 ms; the pool came from Redis (`discovery_cache;desc=hit`), so the member query did not run; no `discovery_article_vectors` because the account is not personalized |
| Subscribe to `SlaxPsychology`, then reload | `followed: true`, position 44 of 44 on the wall, no stream article from it; unsubscribed afterwards |
| `discovery_cache` naming | The anonymous read was first reported as `discovery_cache;dur` beside `discovery_cache;desc`; it was renamed `discovery_page` and covered by a test |

### HTML edge cache

| Request | Result |
| --- | --- |
| `/discovery`, `Accept-Language: zh-CN`, twice | `x-dcache: store` in 686 ms, then `hit` in 5 ms; 248 KB with 44 covers, `lang="zh"` |
| `Accept-Language: en-US`, twice | `store` then `hit`, `lang="en"` |
| `Accept-Language: zh-CN` with `i18n_redirected=en` | `hit` on the English copy, matching the rendered language |
| Session cookie | no `x-dcache`, `Cache-Control: private, no-store`, page shows My Inbox |
| Unrelated cookie | `hit` |

### Events

Each row is what the page posted to `/events`; `screen_name=discovery` unless noted.

| Action | Recorded |
| --- | --- |
| Open the page | `screen_viewed` with `signed_in`, `personalized`; `discovery_section_viewed` for `lead` and `strip` |
| Scroll to the bottom | `discovery_scroll_depth` 25, 50, 75, 100 once each; `wall` and `suggest` section views |
| Swipe the strip about two screens | one `discovery_strip_scrolled` with `max_position` 8 and `item_count` 23 after it settled |
| Click the lead title, middle-click a strip picture | `discovery_article_open` with bookmark, Collection, `placement` `lead` / `strip`, `position` 0 / 3, `match: false` |
| Open a Collection from the wall, open its first article, close | `discovery_collection_open` with `placement: wall`; `discovery_article_open` with `placement: panel`; `discovery_panel_closed` with 407 ms |
| Follow the panel's link to the Collection page | `discovery_collection_page_open`; leaving Discover posted `discovery_panel_closed`; the Collection page posted `collection_opened` with `opened_from: discovery` and removed the hint from the address |
| Type `a`, then `AI` | one `discovery_filter_used` with `query_length` 2 and `result_count` 19 |
| Open an article link in its own page | `bookmark_opened` with `opened_from: discovery`; the hint was removed from the address |
| Sign in from the top bar | `element_clicked` `discovery_sign_in_button`; the modal's `screen_viewed` (`screen_name=signup`) with `source_screen: discovery`, `presentation: modal`, `trigger_element_id: discovery_sign_in_button` |
| Subscribe from a wall cover while signed out | `element_clicked` `discovery_subscribe_button` with the Collection; the modal's `screen_viewed` with the same trigger and `collection_id` |
| Email sign-in with a Discover attribution | login succeeded; the `user_created` fact was sent to the configured remote pipeline and not read |
| Every `/events` request aborted | 11 requests failed; no page error; the panel loaded 6 articles with entry hints and closed; subscribe opened the sign-in modal |

## Not verified

- Production and beta latency of the signed-in path, including the Upstash read of the pool, waits for the release; the test environment shows an empty Discover because its `PUBLISHER_USER_IDS` is empty.
- Personal ranking over the shared pool in a running environment, for the reason above.
- The Cloudflare edge cache itself; workerd's Cache API stands in for it.
- Google sign-in redirect and the server `user_created` and `user_logged_in` facts in the warehouse.
- Event dictionary registration and warehouse records (task 4.3), which live in the analytics repository.

## UI acceptance

This change adds no visible or accessibility-affecting change: the page, panel and modal render as before, links only gain the existing entry parameter, and events, caching and timing are not shown. Human hands-on acceptance under `DESIGN.md` §10.2 therefore does not apply.
