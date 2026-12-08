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
- Latency and cost of the anonymous endpoint with production traffic. It has no response cache and no dedicated rate limit.
- The release step for `IMAGER_CHECK_DIGST_SALT` on the AI Worker.
- Warehouse ingestion of the new `screen_viewed` (`screen_name=discovery`), `element_clicked` (`element_id=discovery_collection_open`) and subscribe events with `screen_name=discovery`.

## Hands-on acceptance

The change requester asked for the pull request before trying the implemented page, so it opened as a draft.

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

Final acceptance is pending. The pull request leaves draft after the change requester confirms the page (`DESIGN.md` §10.2).
