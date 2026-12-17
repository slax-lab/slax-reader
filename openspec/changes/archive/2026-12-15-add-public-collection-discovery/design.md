# Design

## Context

Every Reader account owns one starred Collection (`sr_user_collection`); its members are the owner's readable starred bookmarks. The operator publishes curated Collections from the accounts listed in the Worker variable `PUBLISHER_USER_IDS`. Their article vectors already carry `recommendable: true`, and every Collection has a mean-member vector `c:<id>` in the Collection index.

The public Collection page `/c/<code>` is server-rendered by Nitro and forwards the reader's token when one exists. Its subscribe button signs anonymous visitors in through a modal and resumes the subscription after the redirect. Discover reuses the subscribe mechanism.

Collection recommendation runs only on the AI Worker; `test/script/vectorArchitecture.test.ts` keeps `ContentRecommendation*` out of the Core Worker's dependency graph.

Pull request #675 extended `/v1/recommendations/collections` on the AI Worker. That endpoint needs a signed-in reader with a Collection preference vector and returns nothing for everyone else, so it cannot serve a public page.

## Goals and non-goals

Goals: a public page that anyone can read, ranking that works without a preference vector, personalization layered on top for signed-in readers, and a subscribe path from both Collections and articles.

Non-goals: Collections from ordinary readers, Mobile or Extension surfaces, a Collection taxonomy, caching signed-in pages, new tables or configuration, and changes to `/v1/recommendations/*`.

## Decisions

### Route and layering

`GET /v1/recommendations/discovery` is added to the existing `ContentRecommendationController`, listed in `AI_ROUTES` so Edge forwards it to the AI Worker, and listed in the anonymous whitelist. A request without `Authorization` is served anonymously; a request with an invalid token is rejected by the existing authentication, as for every other API path. The controller rejects any query parameter, and the orchestrator calls `ContentRecommendationService.discovery(viewerId, publisherIds)` with the parsed `PUBLISHER_USER_IDS`. The response is `private, no-store` because it can contain viewer state.

**One query.** `ContentRecommendationRepo.getDiscovery` reads each open publisher Collection with its stored statistics and, through a `LATERAL` subquery, its 20 newest members by `created_at`, joined to `sr_bookmark` and `sr_bookmark_share` by key; hidden members are filtered out. Values come back as stored, with no expressions in the select list. The service sorts each Collection's members by added time (`starred_at`, or `created_at` when missing), takes the 2 newest for its card and its activity, reads the week count as 0 when `last_weekly_at` is before Monday 00:00 in Asia/Shanghai (`discoveryWeekStart`, the same start as `sr_collection_week_start()`), picks its stream articles, checks covers and cuts excerpts to 400 characters. The `created_at` order is the one the partial `sr_user_bookmark_collection_visible_created_at_idx` index serves, so each Collection costs 20 index rows. Ordering by `starred_at` would read and sort every member: the `(user_id, deleted_at, is_starred, starred_at DESC)` index cannot order by `starred_at` under `deleted_at IS NULL`. On a temporary 1,000,000-row copy of `sr_user_bookmark` and `sr_bookmark` with the same indexes and 2,000 members per publisher, the `created_at` query read 20 index rows and 20 `sr_bookmark` key lookups per Collection in 2 to 4 ms; the `starred_at` order read all 2,000 per Collection and took 166 to 200 ms. On the 44 local publisher Collections the query returned 843 rows, about 610 KB. Reading only the 2 newest left most stream articles without a cover. A signed-in request adds `getFollowedCollectionIds`, one read of the viewer's active subscriptions through the `(user_id, collection_id)` unique index (0.04 ms locally).

**Anonymous cache.** The orchestrator serves anonymous requests from Upstash Redis (`DiscoveryCacheRepo`, key `discovery:anonymous:v3:<RUN_ENV>`, kept 24 hours). A copy younger than 10 minutes is returned as is. An older copy is still returned, and the request asks Redis for a 60-second refresh lock (`SET NX EX`); only the holder rebuilds the page in `waitUntil` and stores it. With no copy, the request builds and stores the page itself. So anonymous traffic reaches the database about once per 10 minutes, and a publisher addition appears for anonymous visitors within about 10 minutes. A Redis failure degrades to building the page per request. Signed-in requests are never cached: they always run the query and the subscription lookup, then the preference and vector reads. Covers are signed before the copy is stored. The environment is part of the key because local, beta and production Workers may share a Redis database.

The Nitro route `/api/discovery` calls this endpoint at `DWEB_API_BASE_URL` with the token from the reader's cookie. When the API rejects the session, it retries once without the token, so a stale cookie never blocks the public page.

Pure scoring lives in `apps/api/src/utils/discoveryRanking.ts`; SQL lives in `ContentRecommendationRepo`.

### Collection pool

A Collection is eligible when its owner is a publisher account and is not deleted, it is open with a non-empty code, its stored member count (`starred_count`) is at least 5, and its newest readable member was added within 90 days. Readability is the existing `PUBLIC_MEMBER` predicate used by Collection recommendation: starred, not deleted, an article or URL type, publicly readable, successful, unmoderated, and shared. A member's added time is its `starred_at`, or `created_at` when missing.

A viewer has subscribed when a subscriber row is not deleted, not cancelled and has not expired. This matches the subscribe action's "already subscribed" test.

### Base score

For each eligible Collection `c` in the pool:

- `activity = ln(1 + week) / ln(1 + max week)`, where `week` is the Collection's weekly count;
- `freshness = exp(-daysSinceNewestPublication / 7)`, over the two newest members;
- `popularity = ln(1 + subscribers) / ln(1 + max(50, max subscribers))`;
- `base = 0.5 * activity + 0.3 * freshness + 0.2 * popularity`.

A zero maximum makes that term zero.

### Weekly count

`sr_user_collection_stats` gains `last_weekly_count` and `last_weekly_at`. The count is the members added since the week of `last_weekly_at` began; a week starts on Monday 00:00 in Asia/Shanghai (`sr_collection_week_start()`, returned as UTC without a zone like the stored timestamps). A member's added time is its `starred_at`, or `created_at` when it was inserted starred without one. The three functions that already maintain `starred_count` maintain the count too: an insert or a star adds the members added this week, restarting from 0 when `last_weekly_at` is from an earlier week; an unstar, soft delete, owner move or hard delete subtracts members added this week while the count is current. A reader treats a count whose `last_weekly_at` is before this week's start as 0, so no scheduled job resets it. `last_modified_at` cannot mark the week, because metadata edits also touch it. The migration backfills the current week for open Collections with per-owner probes of the existing `starred_at` and `created_at` indexes. A rolling seven-day count would need a scheduled job and was not chosen.

### Personalization

The preference is the viewer's article preference vector (built from saved articles). When it is absent, the Collection preference built from subscriptions is used. Without either, the reader is treated as a cold start.

`affinity(c)` is the cosine between the preference and `c`'s mean-member vector, min-max normalized across Collections that have a vector; a Collection without a vector gets 0. The personalized score is `0.6 * affinity + 0.4 * base`. Because the normalization needs a spread, the order is treated as personalized only when at least two Collections have a vector; otherwise the reader gets the base order without recommendation labels.

### Ordering and diversity

Unsubscribed Collections are ordered by the existing `mmrSelect` with `λ = 0.7` and cosine redundancy between mean-member vectors, using the base or personalized score as relevance. A missing vector contributes no redundancy. Subscribed Collections follow in descending score order and carry `followed: true`. When the order is personalized, the first four unsubscribed Collections carry `recommended: true`.

When the vector read fails, the ranking falls back to the base score without MMR and the response reports `personalized: false`. This keeps a vector outage from taking down a public page.

### Article stream

Candidates come from each eligible Collection's 20 newest members: those added within 30 days and published within 180 days, at most two per Collection, members with a cover first. Some WeChat snapshots store only the original publication minute (China Standard Time) as their description; when that minute is earlier than the stored time, it is used as the article's publication time and the description is not shown as an excerpt. For a signed-in viewer, candidates exclude subscribed Collections, whose articles already reach the Inbox. Articles the viewer already saved are not excluded; doing so needs a per-viewer lookup across every candidate, which this change leaves out.

- Anonymous or cold start: descending publication time.
- Personalized: `0.65 * relevance + 0.35 * exp(-ageDays / 14)`, where `relevance` is the min-max normalized cosine between the preference and the article vector, and `ageDays` is measured from publication. Articles whose normalized relevance is at least 0.6 carry `reason: "interest"`.

The stream keeps the first 24 articles in that order, at most 2 per Collection, and drops a repeated URL, ignoring the fragment and `utm_*`, `gclid` and `fbclid` parameters.

### Previews and article fields

Each Collection carries its 2 newest readable members as previews: the cover card's image and newest title. The Collection panel loads up to 6 articles from the existing public Collection route `/api/collection/<code>` when it opens; that list has no covers or excerpts, so panel rows show the title, source and publication date, in the Collection page's publication order. Previews are display-only and never change ranking, as the existing Collection-ranking requirement states.

Every preview and stream article carries its title, source, URL, excerpt, publication time and cover. Stored titles and excerpts can contain HTML character references such as `&quot;`, sometimes doubly encoded, so they are decoded before they are returned. The cover is the bookmark's `content_cover` when it is an `http(s)` URL whose file name passes the Cover checks. The orchestrator signs it with the existing `buildImageProxyUrl`, using the article URL as the referer, so hotlink-protected sources such as WeChat render and visitors' browsers do not contact the source. A cover that cannot be signed is returned empty, and the page shows the Collection's color and mark instead.

### Web page

`apps/web/app/pages/discovery.vue` is server-rendered through the Nitro route `/api/discovery`. The page is whitelisted in `auth.global.ts`, routed through Cloudflare Pages Functions, and listed in the `home` sitemap. It has a fixed top bar with the logo, theme switcher and a sign-in or library link. The sign-in action uses the app's primary button treatment, the accent fill of the Collection subscribe button; the outlined My Inbox link opens `/bookmarks`, whose default view is the Inbox. The change requester compared two clickable directions built from production data (see the proposal) and chose a combination: the front page of direction B above the Collection wall of direction A.

1. **Masthead.** The title Daily Reader and a ruled dateline with the date in Asia/Shanghai and the articles added this week: the sum of the Collections' `week_count` (see Weekly count). An article saved by two publishers counts once per Collection.
2. **Lead and secondary stories.** The first stream article with a cover leads with a large image, headline, excerpt and its Collection. Up to three further articles with covers from other Collections follow. Each shows its Collection chip with a compact subscribe button. When no article has a usable cover, the lead is set in type alone. See Cover checks.
3. **More new articles.** The remaining stream articles in a horizontal strip. An article without a usable cover shows its title in a card the size of an image, with a rule in its Collection's color, and the card grows so every item in the row ends on the same line.
4. **Collection wall.** Every Collection as a cover card: the newest covered preview's image, or the Collection's mark, above a panel in the Collection's palette color with its name, newest title, article count and an inverse subscribe button. A badge shows 为你推荐 for recommended Collections, the week's count, or the last update. 今天更新, 昨天更新 and N 天前更新 compare calendar days in the reader's time zone from the newest preview's `added_at`, so they appear after the page mounts and never come from the server render. A client-side filter matches names, descriptions and preview titles.
5. **Collection panel.** Selecting a card or a Collection chip opens a dialog, 560px wide at the side on wide screens and from the bottom on narrow ones, with the description, counts, subscribe button, up to six newest articles loaded from `/api/collection/<code>` on opening, with loading and failure states, and a link to `/c/<code>`. Escape and the scrim close it, Tab stays inside it, and focus returns to the control that opened it.
6. **Topic suggestions.** A closing section asks which topics readers want as Collections, with no further description. It offers a `mailto:reader@slax.com` link with a prefilled subject, the address the settings page already lists, and a button that opens the existing feedback form through `showFeedbackModal`. The form posts to `/v1/user/report`, which requires a session and accepts only fixed entry points, so Discover sends the library's general-feedback values (`reportType: 'parse_error'`, `entry_point: 'inbox'`) with the section title shown in the form. An anonymous visitor gets the sign-in modal with a redirect back to `/discovery`. A dedicated entry point would need an API change and is left out.

The page is up to 1440px wide, wider than the 1200px app shell, so large windows show more of the wall. The wall fits as many columns as the width allows, at least 220px each and 180px below 768px, with two columns below 600px; at 1920, 1200, 880, 700 and 500px that is 5, 4, 3, 3 and 2. Strip cards are 240px wide, or 72% of narrow screens, so the next card always shows. Below 900px the lead stacks, and below 768px the secondary stories become rows with a thumbnail on the right.

**Cover checks.** Production `og:image` values include site icons (V2EX's 64×64 diamond), logos (gcores' 1024×1024 `app-logo`), CI badges, tracking pixels, small thumbnails, Substack header banners and covers that fail through the proxy.

- The service shows no cover when the file name of the original address names a favicon, logo, icon, badge or avatar, or ends in `.svg` or `.ico`. This is a name heuristic; a real photo named after a logo only loses its image.
- Each Collection's stream articles prefer members with a cover among its 20 newest, so the front page and the strip mostly have pictures.
- Sizes are known only once the browser loads an image. A loaded cover is usable when it is at least 400×200 pixels and its aspect ratio is within 1:3 to 3:1. Every image sits in `DiscoveryArt`, which keeps it transparent until it passes, so an icon never flashes up stretched, and reports an unusable cover to the page.
- The page keeps the reported addresses. A front-page slot whose cover is reported passes to the next article with a cover, so the lead can change once shortly after the page opens; a strip article shows its title card; a wall cover shows its color and avatar.

Each Collection's `avatar` is its publisher account's `sr_user.picture`, the image the Collection page and the Inbox feed switcher show. `DiscoveryAvatar` renders it in the Collection chip and the panel header, and `DiscoveryArt` centers it on the Collection's color when a wall cover has no usable image; a missing or failing avatar falls back to the first character. The avatar images load with `referrerpolicy="no-referrer"`, because the image host answers 403 to foreign referers such as a local or preview origin and 200 without one.

Articles open `/b/<uuid>` in a new tab. Each Collection gets one of eight palette colors (`--slax-discovery-cover-0` to `-7` in `fork.tokens.css`) from a hash of its code. Light cover text reaches at least 5.4:1 on every swatch in light and dark themes; e-ink uses black on white with a black border.

All subscribe buttons for one Collection share one state. `SubscribeCollectionButton` gains `stay-on-page` to skip the Inbox redirect and `source="discovery"`, which sends `screen_name=discovery` with the click and `/discovery` as the subscription referrer. It omits the Collection-page sign-in attribution, whose contract allows only `source_screen=collection`. The redirect returns to `/discovery`. The post-login resumption now claims the pending marker, loads the profile and then subscribes, because email sign-in returns with a session but no loaded profile; this also fixes the resumption on `/c/<code>`.

The layout uses `--slax-*` tokens, so light, dark and e-ink are inherited. The wall's columns follow the width, as described above, down to 320px.

Opening a Collection records `element_clicked` with `element_id=discovery_collection_open`.

## Risks and trade-offs

- **Request cost.** An anonymous request is one Redis read; a rebuild, about once per 10 minutes, runs the single SQL read and one Collection vector read for at most about 50 vectors. A signed-in request runs the SQL read, the subscription lookup, the preference read, the Collection vectors and at most 88 article vectors.
- **Cache freshness.** Anonymous visitors may see a page up to about 10 minutes old, longer only if every rebuild fails. The 10-minute window, 24-hour retention and 60-second lock are constants in the orchestrator.
- **Weights.** The weights are a first calibration based on the current pool. They are constants in one module and covered by tests, so they can be tuned without changing the contract.
- **Publisher configuration.** Pool membership follows `PUBLISHER_USER_IDS`. A Collection published from another account does not appear until that account is added to the variable.
