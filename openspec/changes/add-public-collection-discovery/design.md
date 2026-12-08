# Design

## Context

Every Reader account owns one starred Collection (`sr_user_collection`); its members are the owner's readable starred bookmarks. The operator publishes curated Collections from the accounts listed in the Worker variable `PUBLISHER_USER_IDS`. Their article vectors already carry `recommendable: true`, and every Collection has a mean-member vector `c:<id>` in the Collection index.

The public Collection page `/c/<code>` is server-rendered by Nitro and forwards the reader's token when one exists. Its subscribe button signs anonymous visitors in through a modal and resumes the subscription after the redirect. Discover reuses the subscribe mechanism.

Collection recommendation runs only on the AI Worker; `test/script/vectorArchitecture.test.ts` keeps `ContentRecommendation*` out of the Core Worker's dependency graph.

Pull request #675 extended `/v1/recommendations/collections` on the AI Worker. That endpoint needs a signed-in reader with a Collection preference vector and returns nothing for everyone else, so it cannot serve a public page.

## Goals and non-goals

Goals: a public page that anyone can read, ranking that works without a preference vector, personalization layered on top for signed-in readers, and a subscribe path from both Collections and articles.

Non-goals: Collections from ordinary readers, Mobile or Extension surfaces, a Collection taxonomy, response caching, new tables or configuration, and changes to `/v1/recommendations/*`.

## Decisions

### Route and layering

`GET /v1/recommendations/discovery` is added to the existing `ContentRecommendationController`, listed in `AI_ROUTES` so Edge forwards it to the AI Worker, and listed in the anonymous whitelist. A request without `Authorization` is served anonymously; a request with an invalid token is rejected by the existing authentication, as for every other API path. The controller rejects any query parameter, and the orchestrator calls `ContentRecommendationService.discovery(viewerId, publisherIds)` with the parsed `PUBLISHER_USER_IDS`. The response is `private, no-store` because it can contain viewer state.

The Nitro route `/api/discovery` calls this endpoint at `DWEB_API_BASE_URL` with the token from the reader's cookie. When the API rejects the session, it retries once without the token, so a stale cookie never blocks the public page.

Pure scoring lives in `apps/api/src/utils/discoveryRanking.ts`; SQL lives in `ContentRecommendationRepo`.

### Collection pool

A Collection is eligible when its owner is a publisher account and is not deleted, it is open with a non-empty code, it has at least 5 readable members, and its newest member was added within 90 days. Readability is the existing `PUBLIC_MEMBER` predicate used by Collection recommendation: starred, not deleted, an article or URL type, publicly readable, successful, unmoderated, and shared. A member's added time is `COALESCE(starred_at, created_at)`.

A viewer has subscribed when a subscriber row is not deleted, not cancelled and has not expired. This matches the subscribe action's "already subscribed" test.

### Base score

For each eligible Collection `c` in the pool:

- `activity = ln(1 + recent30) / ln(1 + max recent30)`, where `recent30` counts members published in the last 30 days;
- `freshness = exp(-daysSinceNewestPublication / 7)`;
- `popularity = ln(1 + subscribers) / ln(1 + max(50, max subscribers))`;
- `base = 0.5 * activity + 0.3 * freshness + 0.2 * popularity`.

A zero maximum makes that term zero. Activity and freshness use each article's stored publication time rather than the time it was added. On December 7, 2026 the operator republished many Collections at once, so added times made nearly every Collection look equally fresh; publication time keeps a backfill of old articles from reading as new. The logarithms keep a 700-article Collection from dominating one that publishes a few articles each week. Production subscriber counts are 0–2, so the floor of 50 limits a handful of subscribers to a small bonus instead of deciding the order.

### Personalization

The preference is the viewer's article preference vector (built from saved articles). When it is absent, the Collection preference built from subscriptions is used. Without either, the reader is treated as a cold start.

`affinity(c)` is the cosine between the preference and `c`'s mean-member vector, min-max normalized across Collections that have a vector; a Collection without a vector gets 0. The personalized score is `0.6 * affinity + 0.4 * base`. Because the normalization needs a spread, the order is treated as personalized only when at least two Collections have a vector; otherwise the reader gets the base order without recommendation labels.

### Ordering and diversity

Unsubscribed Collections are ordered by the existing `mmrSelect` with `λ = 0.7` and cosine redundancy between mean-member vectors, using the base or personalized score as relevance. A missing vector contributes no redundancy. Subscribed Collections follow in descending score order and carry `followed: true`. When the order is personalized, the first four unsubscribed Collections carry `recommended: true`.

When the vector read fails, the ranking falls back to the base score without MMR and the response reports `personalized: false`. This keeps a vector outage from taking down a public page.

### Article stream

Candidates are up to 4 of the most recently added readable members per eligible Collection, added within 30 days and published within 180 days. Some WeChat snapshots store only the original publication minute (China Standard Time) as their description; when that minute is earlier than the stored time, it is used as the article's publication time and the description is not shown as an excerpt. For a signed-in viewer, candidates exclude the viewer's own bookmarks, bookmarks the viewer has already saved (by bookmark or URL), and subscribed Collections, whose articles already reach the Inbox.

- Anonymous or cold start: descending publication time.
- Personalized: `0.65 * relevance + 0.35 * exp(-ageDays / 14)`, where `relevance` is the min-max normalized cosine between the preference and the article vector, and `ageDays` is measured from publication. Articles whose normalized relevance is at least 0.6 carry `reason: "interest"`.

The stream keeps the first 24 articles in that order, at most 2 per Collection, and drops a repeated URL, ignoring the fragment and `utm_*`, `gclid` and `fbclid` parameters.

### Previews and article fields

Each Collection carries its 6 most recently added readable members as previews. Previews are display-only and never change ranking, as the existing Collection-ranking requirement states.

Every preview and stream article carries its title, source, URL, excerpt, publication time and cover. Stored titles and excerpts can contain HTML character references such as `&quot;`, sometimes doubly encoded, so they are decoded before they are returned. The cover is the bookmark's `content_cover` when it is an `http(s)` URL. The orchestrator signs it with the existing `buildImageProxyUrl`, using the article URL as the referer, so hotlink-protected sources such as WeChat render and visitors' browsers do not contact the source. A cover that cannot be signed is returned empty, and the page shows the Collection's color and mark instead.

### Web page

`apps/web/app/pages/discovery.vue` is server-rendered through the Nitro route `/api/discovery`. The page is whitelisted in `auth.global.ts`, routed through Cloudflare Pages Functions, and listed in the `home` sitemap. It has a fixed top bar with the logo, theme switcher and a sign-in or library link. The sign-in action uses the app's primary button treatment, the accent fill of the Collection subscribe button; the library link stays outlined. The change requester compared two clickable directions built from production data (see the proposal) and chose a combination: the front page of direction B above the Collection wall of direction A.

1. **Masthead.** A kicker, the title 今日头版 and a ruled dateline with the date and the articles published in the last seven days. That count is the sum of the Collections' `week_count`: readable members whose stored publication time falls in the last seven days. An article saved by two publishers counts once per Collection.
2. **Lead and secondary stories.** The first stream article with a cover leads with a large image, headline, excerpt and its Collection. Up to three further covered articles from other Collections follow. Each shows its Collection chip with a compact subscribe button.
3. **More new articles.** The remaining stream articles in a horizontal strip.
4. **Collection wall.** Every Collection as a cover card: the newest covered preview's image, or the Collection's mark, above a panel in the Collection's palette color with its name, newest title, article count and an inverse subscribe button. A badge shows 为你推荐 for recommended Collections, the week's count, or the last update. A client-side filter matches names, descriptions and preview titles.
5. **Collection panel.** Selecting a card or a Collection chip opens a dialog, 560px wide at the side on wide screens and from the bottom on narrow ones, with the description, counts, subscribe button, six newest articles and a link to `/c/<code>`. Escape and the scrim close it, Tab stays inside it, and focus returns to the control that opened it.
6. **Topic suggestions.** A closing section asks which topics readers want as Collections. It offers a `mailto:reader@slax.com` link with a prefilled subject, the address the settings page already lists, and a button that opens the existing feedback form through `showFeedbackModal`. The form posts to `/v1/user/report`, which requires a session and accepts only fixed entry points, so Discover sends the library's general-feedback values (`reportType: 'parse_error'`, `entry_point: 'inbox'`) with the section title shown in the form. An anonymous visitor gets the sign-in modal with a redirect back to `/discovery`. A dedicated entry point would need an API change and is left out.

Below 768px the secondary stories become rows with a thumbnail on the right, and the wall has three columns down to 600px and two below. Every image sits in `DiscoveryArt`, which paints the Collection's color and mark underneath and drops the image when it fails or its aspect ratio is outside 1:3 to 3:1; production data includes Substack header banners and covers that fail through the proxy.

Articles open `/b/<uuid>` in a new tab. Each Collection gets one of eight palette colors (`--slax-discovery-cover-0` to `-7` in `fork.tokens.css`) from a hash of its code. Light cover text reaches at least 5.4:1 on every swatch in light and dark themes; e-ink uses black on white with a black border.

All subscribe buttons for one Collection share one state. `SubscribeCollectionButton` gains `stay-on-page` to skip the Inbox redirect and `source="discovery"`, which sends `screen_name=discovery` with the click and `/discovery` as the subscription referrer. It omits the Collection-page sign-in attribution, whose contract allows only `source_screen=collection`. The redirect returns to `/discovery`. The post-login resumption now claims the pending marker, loads the profile and then subscribes, because email sign-in returns with a session but no loaded profile; this also fixes the resumption on `/c/<code>`.

The layout uses `--slax-*` tokens, so light, dark and e-ink are inherited. The wall has four columns, three below 1100px and two below 600px, down to 320px.

Opening a Collection records `element_clicked` with `element_id=discovery_collection_open`.

## Risks and trade-offs

- **Request cost.** An anonymous render runs two SQL reads and one Collection vector read for at most about 50 vectors. A signed-in render adds the preference read and at most 120 article vectors. No cache is added; one can follow if traffic requires it.
- **Weights.** The weights are a first calibration based on the current pool. They are constants in one module and covered by tests, so they can be tuned without changing the contract.
- **Publisher configuration.** Pool membership follows `PUBLISHER_USER_IDS`. A Collection published from another account does not appear until that account is added to the variable.
