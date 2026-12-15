# Validation

Verification ran on December 7, 2026 in a local worktree on branch `feat/discovery-collections`, cut from `origin/dev` at `fb5bbc91`. It covers the redesigned page: the front page of direction B above the Collection wall of direction A (see the proposal).

## Requested outcomes

| Outcome | Result | Limits |
| --- | --- | --- |
| Anonymous visitors can open `/discovery`, find Collections and articles, and filter the wall | verified | Production Collections imported locally, 20 newest articles each |
| A visitor can subscribe from an article, a cover or the Collection panel; an anonymous visitor signs in and returns to a completed subscription | verified | Email-code sign-in only; Google and Apple redirects not exercised |
| Signed-in readers see subscription state, with subscribed Collections last | verified | |
| Signed-in readers see recommended Collections first | partial | Real SQL and production Collections with stub vectors; not shown on the live page (see below) |
| The page works across widths and themes | verified | 1280px light, 768px dark and e-ink, 390px light, 320px dark |

## Automated checks

| Command | Result |
| --- | --- |
| `pnpm api -- typecheck` | passed |
| `pnpm api -- lint` | 0 errors; 317 existing warnings |
| `pnpm api -- test` | 296 files passed, 21 skipped; 4,766 tests passed, 172 skipped |
| `pnpm api -- test test/script/layerArchitecture.test.ts test/script/vectorArchitecture.test.ts` | 2 files, 70 tests passed |
| `pnpm web -- typecheck` | passed |
| `pnpm web -- test` | 289 files passed, 1 skipped; 3,569 tests passed, 3 skipped |
| `npx eslint` on the 18 Web files this branch adds or changes | 0 errors; 1 existing warning in `TabsSidebar.spec.ts` |
| `pnpm web -- lint` | fails on 80 existing `simple-import-sort` errors in 79 files that this branch does not touch. The same error reproduces on `apps/web/config/env.ts` in the primary checkout. |
| `pnpm exec openspec validate --all --strict` | 220 passed, 0 failed |

Two failures from an earlier run were resolved before the final run:

- `test/script/workerTopology.test.ts` failed because the AI Worker now reads `IMAGER_CHECK_DIGST_SALT` to sign covers. The key was added to `RUNTIME_KEYS.ai` in `script/deploy/runtimeKeys.ts`. The AI Worker does not hold this secret yet, so the release precondition will ask for `pnpm api -- secrets:sync` before the first release of this change.
- `tests/unit/composables/useSlaxRoutes.spec.ts` and, in a second run, `tests/unit/components/Login/SignInLanguageOffer.spec.ts` timed out while the full suite ran alongside the API suite or browser checks. Both passed alone twice and in the final full run on an otherwise idle machine.

New or extended tests:

- API: `test/utils/discoveryRanking.test.ts` (eligibility, base score, publication-time activity, subscriber cap, MMR, personalization, article stream, entity decoding, WeChat excerpts and publication minutes), `test/domain/collectionDiscovery.test.ts` (PGlite pool, visibility, subscription state, week counts, covers and excerpts, viewer exclusions, preference fallback, missing and failing vectors), and the Discover boundary with cover signing in `test/handler/http/contentRecommendationController.test.ts`.
- Web: `tests/unit/pages/discovery.spec.ts`, `tests/unit/components/Discovery/DiscoveryArt.spec.ts`, `tests/unit/server/discovery.spec.ts`, `tests/unit/utils/discovery.spec.ts`, and additions to the subscribe-button, sidebar and auth-middleware specs.

## Running environment

The local API (`pnpm api -- dev`, Workers on `localhost:8787`) and Web (`pnpm web -- dev`, `localhost:3000`) ran against the local PostgreSQL container. Browser checks used an isolated Chromium profile.

Substituted or local-only dependencies:

- **Publisher data.** The 44 production publisher Collections were imported into the local database under accounts `300000001`–`300000044`, with their production codes, names and descriptions, and the 20 newest public articles of each: 838 articles, 669 of them with covers. Only 20 articles per Collection were imported, so most cards read 共 20 篇 and 本周 +20, and the dateline counts 432 articles this week; production counts are larger and spread differently.
- **Publisher configuration.** A git-ignored local configuration copy set `PUBLISHER_USER_IDS` to the 44 accounts.
- **Vectors.** The local AI Worker reads a remote test vector index that has no vectors for these Collections, so the live page showed the base order for every visitor. Personalization was exercised with stub vectors, as described below. No vectors were written.
- **Covers.** Covers loaded through the local image proxy from their original hosts, including WeChat.

### Anonymous visitor

- `GET /discovery` without a session rendered on the server with all 44 Collections and 24 stream articles. The masthead read 今日头版, 2026年12月7日星期一, 44 个合集持续更新 and 本周新收录 432 篇.
- The lead was a 心理学讲人话 article with its cover, excerpt and Collection chip. Three secondary stories followed from Lenny · 产品与增长, 赛场下的生意 and 求职与裁员现场, then a strip of 20 further articles at most two per Collection.
- The wall's base order started with 早点地图, 大厂宕机与安全事件复盘 and Coding Agent 工具箱 and ended with 用数据看 AI (updated 12 days ago), HackerTube, 看得见的数据与思想长文 and 国家医保局政策解读 (updated 20 days ago).
- Selecting the 县城来信 cover opened the panel with its description, counts (共 20 篇, 本周 +20, 今天更新), subscribe button and six newest articles. Focus moved to the close button and page scrolling locked. Escape closed it, returned focus to the cover and restored scrolling.
- Filtering by 县城 left 早点地图 and 县城来信. A query with no match showed the empty message; 清除筛选 restored all 44.
- Selecting 订阅 on a cover opened the existing sign-in modal.
- Real data exposed two image problems, both fixed: a Lenny article's cover is a 1456×104 Substack banner that cropped into a blank frame, and a 存储芯片涨价与断供 cover failed through the proxy and showed a broken-image icon. `DiscoveryArt` now falls back to the Collection's color and mark in both cases. After the fix, 55 of 68 image slots showed images and none showed a broken image.
- The browser console showed a hydration class mismatch on every subscribe button: a root-level template comment in `SubscribeCollectionButton` made server rendering drop the parent's class and scope attribute. The comments moved inside the buttons; the server HTML now carries the class and the console has no hydration warnings.

### Subscribe through sign-in

1. An anonymous visitor selected 订阅 on the 早点地图 cover. The sign-in modal opened and the pending subscription was stored.
2. The visitor signed in with email code sign-in as `discovery-reader@internal.invalid` (user `100000007`). The code came from the local API log. The browser returned to `/discovery`.
3. The return subscribed 早点地图: its cover showed 已订阅. After a reload, 早点地图 was last on the wall (position 44 of 44) with the subscribed state, and the top bar showed 我的书库.
4. Signed in, selecting 订阅 on 大厂宕机与安全事件复盘 kept the reader on `/discovery`, showed “已订阅，新文章会出现在 Inbox” and switched its button to 已订阅.

The first implementation fixed a related defect that also affected `/c/<code>`: email sign-in returns with a session but no loaded profile, so the pending subscription was not resumed. The button now claims the marker, loads the profile and then subscribes.

### Personalization

`ContentRecommendationService.discovery` ran against the local database with the 44 production Collections and stub vectors: one axis per Collection, and a reader preference leaning towards 历史播客精选 and 它凭什么进博物馆 with some 值得看的建筑与城市.

- Anonymous: not personalized; base order starting with 早点地图.
- User `100000007`: personalized. The order started with 历史播客精选, 它凭什么进博物馆, 值得看的建筑与城市 and Coding Agent 工具箱, all marked recommended. The subscribed 早点地图 and 大厂宕机与安全事件复盘 were 43rd and 44th. The first four stream articles came from the two preferred Collections and were marked as interest matches.

Not exercised: ranking with real Vectorize mean-member and preference vectors, and the personalized headings on the live page.

### Layout and themes

- 1280px, light: lead with image and text side by side, three secondary stories in a row, a four-column wall and the panel at the side. No horizontal overflow.
- 768px, dark: the dark palette applied to the page, covers and panel. Secondary stories became rows with a thumbnail on the right and the wall had three columns. Before that change the secondary stories each took a full-width image and the page was about 13,000px tall; after it, about 7,300px. No horizontal overflow.
- 768px, e-ink: black on white with grey cover blocks and black borders. No horizontal overflow.
- 320px, dark: no horizontal overflow (`scrollWidth` 320); the wall had two 138px columns, Collection chips truncated long names, and each subscribe button kept 52×36.
- 390px, light: single-column front page, secondary rows, two-column wall (173px cards, 52×36 subscribe buttons) and the panel as a bottom sheet. No element overflowed the viewport outside the horizontal strip.

Screenshots of these states are attached to the pull request.

## Not verified

- Ranking with real vectors in a deployed environment. Personalization should be checked on dev or beta once the publisher Collections have mean-member vectors.
- Google and Apple sign-in returning to Discover. Both use the same redirect and pending-subscription marker as email sign-in.
- Latency and cost with production traffic. Anonymous pages come from the Redis copy (Round 2 onward); signed-in pages run the query per request, and there is no dedicated rate limit.
- The production query plan. The `created_at` plan was measured on a temporary 1,000,000-row copy with the production indexes (Round 7), not on the production database.
- The weekly-count backfill in the migration on production data: it updates every open Collection with additions this week, and its duration there is unknown.
- The release step for `IMAGER_CHECK_DIGST_SALT`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on the AI Worker.
- Warehouse ingestion of the new `screen_viewed` (`screen_name=discovery`), `element_clicked` (`element_id=discovery_collection_open`) and subscribe events with `screen_name=discovery`.

## Hands-on acceptance

The change requester asked for the pull request before trying the implemented page, so it opened as a draft. The change requester reviewed the running page in the seven rounds below and accepted it on December 9, 2026 by asking for the pull request to be updated; Round 8 records the automated-review fixes made afterwards.

### Round 1: December 8, 2026

The change requester reviewed the page in the local environment and asked for five adjustments:

1. Widen the Collection panel. It is now 560px wide on wide screens, up from 460px.
2. Use the system button style for sign-in. The top-bar sign-in action now uses the app's primary button: accent fill, `--slax-btn-text` label, 40px high, as on the Collection subscribe action. The library link stays outlined.
3. Remove the masthead description and 44 个合集持续更新. The dateline now shows only the date and 本周新收录 N 篇.
4. Explain how the week counts are computed. See "Week counts" below.
5. Add a topic-suggestion section at the bottom. It offers 提交建议, which opens the existing feedback form, and an email link to reader@slax.com with a prefilled subject.

Checked in the local environment with the same imported data:

- 1280px, light, anonymous: the masthead shows 2026年12月8日星期二 and 本周新收录 419 篇, with no description or Collection count. The sign-in button is accent-filled (`rgb(180, 88, 55)` with a `rgb(250, 248, 242)` label) and 40px high. The Collection panel measures 560px. The suggestion section renders below the wall. 提交建议 opens the sign-in modal, and the email link is `mailto:reader@slax.com?subject=Slax%20Reader%20%E5%90%88%E9%9B%86%E4%B8%BB%E9%A2%98%E5%BB%BA%E8%AE%AE`.
- 390px, light: no horizontal overflow; the two suggestion buttons are 40px high and fit on one row.
- 1280px, signed in as user `100000007`: 提交建议 opened the feedback form titled 建议一个合集主题, with follow-up through the reader's email. Submitting a test suggestion stored one `sr_user_report` row for user `100000007` with type `parse_error`.
- `tests/unit/pages/discovery.spec.ts` covers both suggestion paths and the removed masthead text (8 tests). After these changes `pnpm web -- typecheck` passed, eslint on the changed files reported no errors, and `pnpm web -- test` passed 3,570 tests with 3 skipped. One test, `useSlaxRoutes.spec.ts`, timed out importing `#imports` while an unrelated Xcode build held the machine at a load average near 700. It passed alone twice; it also timed out under load in the earlier runs.

Not changed: the feedback form keeps its generic placeholder (请描述你遇到的问题), and suggestions arrive as general feedback with `entry_point: inbox`, because `/v1/user/report` accepts only fixed entry points.

#### Week counts

A Collection's 本周 +N badge is `week_count`: its readable members whose stored `published_at` is within the last seven days and not in the future. The dateline total is the sum of `week_count` over the eligible Collections, so an article in two publishers' Collections counts twice. Both count publication time, not the time the publisher added the article.

The stored publication time of many WeChat articles is the capture time. The panel and the stream already display the original minute that the snapshot kept in its description, which is why a Collection marked 本周 +20 can list articles from November. In the local data on December 8, 2026:

- 419 members have a stored publication time in the last seven days; this is the dateline figure.
- 308 remain when the WeChat original minute is used, as the page does for display; 111 WeChat articles are counted as new only because of their capture time.
- 623 members were added in the last seven days.
- The largest gaps: 它凭什么进博物馆 20 against 4, 新规落地清单, 县城来信 and 下班后学点啥 20 against 7, 专辑背后 and 早点地图 20 against 8.

The counts were left as specified pending the change requester's decision on whether to count the original minute and whether to relabel 本周新收录, which reads as "added this week".

Later rounds replaced this count, so the label now matches it: `week_count` is the trigger-maintained `last_weekly_count`, the members starred since Monday 00:00 in Asia/Shanghai, read as 0 when kept from an earlier week (`design.md`, Weekly count). Publication times no longer affect it.

### Round 2: December 8, 2026

The change requester asked how the week count is queried and whether it is cached, and asked to:

1. Remove the masthead kicker SLAX READER · 发现.
2. Rename the masthead 今日头版 to Daily Reader, in both languages.
3. Remove the suggestion section's description.
4. Hold the push and add caching with minimal changes, because the page must not stack several SQL queries per request. After discussing the options, the change requester chose an Upstash Redis copy for anonymous visitors and a live computation for signed-in readers.

The count had no cache: every render ran three SQL reads, `private, no-store` on both the API and the Nitro route.

Changes: the three reads became one query (`getDiscovery`), anonymous requests are served from Redis as described in `design.md`, and the masthead and suggestion section lost the removed text.

Checked in the local environment:

- 390px and 1280px, light, anonymous: the masthead reads Daily Reader above 2026年12月8日星期二 and 本周新收录 416 篇, with no kicker; the suggestion section shows only 想看什么主题的合集？ and its two buttons; no horizontal overflow.
- The merged query passed the 16 PGlite scenarios in `test/domain/collectionDiscovery.test.ts` unchanged: eligibility, visibility, subscription state, week counts, covers and excerpts, viewer exclusions and the vector fallbacks.
- Anonymous cache against the local Upstash database: three consecutive `GET /v1/recommendations/discovery` requests took 2.10s (miss, page built and stored), 0.38s and 0.34s, and all three returned the same `generated_at`, so the second and third did not rebuild. The stored page is about 235 KB with 44 Collections and 24 articles.
- Signed-in, as user `100000007` through email-code sign-in: two requests 1.1 seconds apart returned different `generated_at` values, so each was computed live, with 早点地图 and 大厂宕机与安全事件复盘 subscribed and last.
- `test/handler/http/contentRecommendationController.test.ts` covers a fresh hit, a miss and a Redis failure, a stale copy with one background rebuild, a lost refresh lock and the signed-in bypass.
- `workerTopology.test.ts` now requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on Core and AI, and passed with them added to `RUNTIME_KEYS`; `vectorArchitecture.test.ts` checks the orchestrator's new cache dependency. After these changes: `pnpm api -- typecheck` passed, `pnpm api -- lint` reported 0 errors, `pnpm api -- test` passed 4,769 tests with 172 skipped, `pnpm web -- typecheck` passed and `pnpm web -- test` passed 3,571 tests with 3 skipped.

Not verified: the AI Worker's Upstash secrets in a deployed environment, and the refresh lock under concurrent production traffic.

### Round 3: December 8, 2026

The change requester asked to label the signed-in top-bar link My Inbox. Both languages now read My Inbox; the link still opens `/bookmarks`, whose default view is the Inbox. `tests/unit/pages/discovery.spec.ts` checks the label (8 tests pass). The change requester was then reviewing the page signed in with Google as user `100000008`; the API log shows that session's Discover requests answered 200. A scripted check of the signed-in server render with a session cookie returned 502 without reaching the API. Round 4 found the cause: another project's development server also listens on port 3000 over IPv4, while the Nuxt server listens on `[::1]:3000`, and the script resolved `localhost` to IPv4. Requests made explicitly to `[::1]:3000` render the signed-in page.

### Round 4: December 8, 2026

The change requester rejected the merged query as still too heavy, because it scanned every member of every publisher Collection, and asked for the simplest index-bounded read, a weekly count maintained by triggers rather than counted on read, a live computation for signed-in readers, and the Collection panel's articles loaded only when it opens.

Changes:

- Migration `20261208000000_add_collection_weekly_count` adds `last_weekly_count` and `last_weekly_at`, `sr_collection_week_start()`, the weekly logic in the three member-count trigger functions and the current-week backfill. The week is the calendar week from Monday 00:00 in Asia/Shanghai, because a rolling seven-day count would need a scheduled job.
- `getDiscovery` reads the stored statistics and, per Collection, at most 4 rows of the Collection list index to keep the 2 newest readable members. `getFollowedCollectionIds` reads a signed-in viewer's subscriptions. The stream no longer excludes articles the viewer saved.
- The response carries 2 previews per Collection with `added_at` and no `recent_count` or `last_added_at`; the anonymous cache key moved to `v2`.
- The panel loads up to 6 articles from `/api/collection/<code>` on opening, without thumbnails or excerpts. Relative day labels render in the browser; the dateline uses Asia/Shanghai.

Evidence:

- `test/infra/collectionWeeklyCountMigration.test.ts` runs the real migration on PGlite with the production trigger attachments: backfill of this week only and of open Collections only, Monday 00:00 in Asia/Shanghai, inserts, stars, unstars, soft and hard deletes, an owner move, a restart after an earlier week, and members inserted or restored with an earlier added time (6 tests).
- The local database applied the migration with `prisma migrate deploy` rather than the documented `migration:local`, whose `prisma migrate dev` can offer to reset a drifted database holding the imported data. The backfill gave 35 Collections a count, 468 members in total.
- `EXPLAIN ANALYZE` on the local database with the 44 publisher IDs as a literal list: an Index Only Scan of `sr_user_bookmark_collection_visible_created_at_idx` returned 2 rows per Collection, followed by 88 `sr_bookmark` and 88 `sr_bookmark_share` key lookups, in 2.7 ms. The subscription read used `sr_user_collection_subscriber_user_id_collection_id_key` in 0.04 ms. With 59 local Collections, the planner read the Collection and stats tables through their primary and `collection_id` indexes instead of `owner_id`; the plan on the production tables was not checked.
- Anonymous API: 44 Collections, 24 stream articles, 2 previews each, 103 KB instead of 235 KB; the first request built the page in 1.7 s and the next two returned the cached `generated_at` in 0.30 s and 0.24 s.
- Signed-in API, as a new local user: two requests returned different `generated_at` values. The signed-in server render through `[::1]:3000` showed My Inbox.
- Browser, 1280px light, anonymous: dateline 本周新收录 468 篇; the 早点地图 panel was 560 px wide and listed its 6 newest articles after loading; relative labels appeared after mounting with no hydration warning. The first panel attempt returned 502 because the restarted Web server had lost its local `BACKEND` service binding; restarting the Web server fixed it.
- Browser, 390px light: no horizontal overflow; the 心理学讲人话 panel opened as a bottom sheet and listed 6 articles.
- `pnpm api -- gen:all`, `typecheck`, `lint` (0 errors) and `test` (4,774 passed, 172 skipped), and `pnpm web -- typecheck` and `test` (3,571 passed, 3 skipped).

Not verified: the query plan and the backfill duration on production-sized tables, and the migration on the shared production database through beta.

### Round 5: December 8, 2026

The change requester pointed out that the Collections already have avatars. The page still showed the first-character mark, because the response carried no avatar and the local data dated from before the avatars were set.

- The production avatars are the publisher accounts' pictures, `https://reader-img.slax.com/image/collection-icons/v2/<code>.jpg`, served as `publisher_avatar` by the public Collection route. A read-only fetch of that route for all 44 codes copied them into the local `sr_user.picture` rows; all 44 have one.
- The response now carries `avatar` from `sr_user.picture`, keeping only `http(s)` addresses; the anonymous cache key moved to `v3`. The chip, the panel header and the cover fallback show it.
- In the browser the avatars first failed: the image host answered 403 to the `localhost` referer, 200 without a referer and 200 with `https://r.slax.com/`. With `referrerpolicy="no-referrer"`, at 1280px all 24 chip avatars and 15 of 16 fallback avatars loaded, the 早点地图 panel header showed its 512 px avatar at 50 px, and nothing overflowed.
- Tests: `test/domain/collectionDiscovery.test.ts` checks the avatar and the rejected `javascript:` address; `DiscoveryAvatar.spec.ts` and `DiscoveryArt.spec.ts` check the avatar and its fallback. Afterwards `pnpm api -- typecheck`, `lint` (0 errors) and `test` (4,774 passed, 172 skipped), and `pnpm web -- typecheck` and `test` (3,573 passed, 3 skipped) passed.

### Round 6: December 8, 2026

The change requester asked why every Collection read 昨天更新 and required the reader's browser time zone. The labels already used the browser's zone; the local data was the December 7 import, whose newest additions were at most 22:36 on December 7 in Beijing, viewed on December 8. Production then showed additions on December 8 for 县城来信 (15:44) and 心理学讲人话 (07:51 Beijing).

- The response's `added_at` used `created_at`, while the Collection page shows `starred_at`. Production 早点地图's newest member was starred on December 5 and recreated on December 7 by a republication. `added_at` is now `COALESCE(starred_at, created_at)`, in the Collection page's `created_at` order; `test/domain/collectionDiscovery.test.ts` checks a republished member.
- The local data was refreshed from the public Collection routes: the 20 newest members of each of the 44 Collections, the publisher pictures, the production member counts in `starred_count`, and article metadata for 113 new members. The insert triggers recomputed the weekly counts.
- The refreshed anonymous page, after the 10-minute window: 43 eligible Collections, 本周新收录 142 篇. In a browser whose zone is Asia/Shanghai, 18 Collections read 今天更新, 3 昨天更新 and the rest 2 to 81 天前更新; the lead and secondary stories read 今天更新.
- `tests/unit/utils/discovery.spec.ts` passed with `TZ` set to America/Los_Angeles, Asia/Shanghai and Europe/London. Afterwards `pnpm api -- typecheck`, `lint` (0 errors) and `test` (4,774 passed, 172 skipped), and `pnpm web -- typecheck` and `test` (3,573 passed, 3 skipped) passed.

The local weekly counts only cover the 20 imported members per Collection, so a Collection with more additions this week reads lower than in production.

### Round 7: December 8, 2026

The change requester found the refreshed front page ugly. With the December 8 data the lead was V2EX's 64×64 `diamond-blue.png` stretched over the lead frame, a secondary story showed gcores' 1024×1024 `app-logo`, and the strip was a row of Collection colors with avatars, because most Collections' two newest members have no cover. In that render 29 covers were usable, 24 frames showed the avatar fallback and 14 had not loaded.

A first fix measured the leading covers in the browser and held the front page for up to 1.5 seconds; the change requester rejected it as too heavy and asked the query to read 20 members per Collection instead. The result:

- `getDiscovery` reads the 20 newest members per Collection by `created_at` and returns them as stored; the service sorts them by added time, picks the newest 2 for each card and, for the stream, at most 2 recent members per Collection, those with a cover first, and reads stale week counts as 0. A first version filtered the rows in SQL with window functions; the change requester asked to keep the SQL minimal, without expressions. A later version ordered by `starred_at`; on a temporary copy with 1,000,000 rows in `sr_user_bookmark` and `sr_bookmark` and 2,000 members per publisher, that read all 2,000 members per Collection and took 166 to 200 ms, because the `starred_at` index cannot order under `deleted_at IS NULL`. The final `created_at` order reads 20 index rows and 20 `sr_bookmark` key lookups per Collection, 880 rows in 2.0 to 3.8 ms on that copy. On the local data it returns 843 rows, about 610 KB. The anonymous page then had all 44 local Collections, 本周新收录 143 篇, the sum stored in `sr_user_collection_stats`, and 24 articles, 22 with a cover.
- The service drops covers whose file name names a favicon, logo, icon, badge or avatar, or ends in `.svg` or `.ico`; the gcores logo no longer appears.
- An intermediate version took the newest member by `created_at` as the last addition, so Collections whose newest member by that order kept an old star time, such as SlaxHackerTube (starred in 2018), SlaxJobsLayoffs and SlaxSmallShops, read as dormant: 41 Collections and 本周新收录 137 篇. Sorting by added time in the service lists all 44. `test/domain/collectionDiscovery.test.ts` covers a republished member with an old star.
- In the browser, covers stay hidden until they load at least 400×200 within 1:3 to 3:1. At 1280px the server render led with the V2EX article; its icon failed the check, and the lead moved to 微软 365 全球宕机 10 小时 (1280×544) with secondary stories at 1035×440, 1500×750 and 1080×1080. No icon or logo was shown.
- Strip articles without a usable cover show their title in a card with a rule in the Collection's color, and the cards grow so the row ends on one line; at 390px the first four items measured 279 px each. The wall keeps its color and avatar fallback.
- At 320, 390, 700, 820, 1024 and 1280px nothing overflowed horizontally; the lead stacked below 900px and the secondary stories became rows with right-hand thumbnails below 768px.
- Checks: `pnpm api -- typecheck`, `lint` (0 errors, 317 existing warnings) and `test` (4,779 passed, 172 skipped); `pnpm --filter @apps/slax-reader-dweb typecheck` and `pnpm web -- test` (3,576 passed, 3 skipped). `eslint .` in `apps/web` reports 80 existing errors in files this change does not touch, none in the Discover files.

The change requester then asked for responsive checks by resizing the browser window rather than emulating devices. Resizing one tab from 1920 to 500px without reloading showed that the wall stayed at 4 columns in a 1200px column on a 1920px window, and that below 600px a strip title card took 72% of the width, about 410 by 280 px and mostly empty. The page is now up to 1440px wide, the wall fits columns to the width, and strip cards are 240px wide. Resized again, without reloading: at 1920px the content is 1440px with 5 wall columns of 259px; at 1200px 4 of 269px; at 880px 3 and a stacked lead; at 700px 3 of 213px and secondary rows; at 500px, the narrowest Chrome window on macOS, 2 of 228px. Nothing overflowed horizontally at any size, and strip cards measured 240 by 268px throughout.

The lead excerpt can still be page chrome when a site's description is its navigation, as V2EX's `Home Sign Up Sign In …` was; that article no longer leads, and the excerpt is unfiltered.

### Acceptance: December 9, 2026

The change requester, the product owner who requested the page, accepted Discover after the seven rounds above and asked for the pull request (`DESIGN.md` §10.2). Adjusted across the rounds: a wider Collection panel, the system button for sign-in, the masthead renamed Daily Reader without its description, My Inbox, the topic-suggestion section, Collection avatars, day labels in the reader's time zone, one query with trigger-maintained weekly counts and an anonymous Redis copy, the cover checks with title cards, and the window-fitted wall.

### Round 8: December 9, 2026, automated review

The pull request review reported two Important Compliance findings and nits:

- Strip articles offered no subscribe action, which the delta spec requires for every article. The strip chip now shows the compact subscribe button and shares the Collection's subscription state; `tests/unit/pages/discovery.spec.ts` checks three controls for Collection A, including the strip's. In the browser at 1440px and 500px windows the button fits the 240px card next to the truncated Collection name, and nothing overflows. This visible change came after the acceptance above.
- The acceptance was not recorded; it is recorded above.
- Freshness now uses the original WeChat minute, as the page displays, so an old article captured today does not look fresh; `test/domain/collectionDiscovery.test.ts` failed before the fix and passes after it.
- `DiscoveryArt` retries the avatar when the Collection changes, which happens when a failed lead cover passes its slot to another Collection; `DiscoveryArt.spec.ts` covers it.
- Not changed: paid Collections still return through the payment page, because publisher Collections are free; a Collection created with members starred this week starts its weekly count at 0 until its next addition, because the Collection-insert trigger is not touched.

