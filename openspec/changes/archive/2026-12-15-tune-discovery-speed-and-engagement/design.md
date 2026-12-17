# Design

## Context

`add-public-collection-discovery` serves `GET /v1/recommendations/discovery` from the AI Worker. Anonymous requests read one page from Upstash Redis (`discovery:anonymous:v3:<RUN_ENV>`), rebuilt in the background after 10 minutes under a 60-second lock. Signed-in requests run `ContentRecommendationService.discovery` in full: the query over each publisher Collection's 20 newest members, the viewer's subscriptions and preference vector, then the Collection vectors, then the article vectors of up to two candidates per Collection. Beta measurements are in the proposal.

## Shared pool

The orchestrator builds a viewer-independent `DiscoveryPool` and both pages from it:

- `generated_at`; for each eligible Collection its id, code, name, description, avatar, statistics, last addition and newest publication time, its two newest members as signed previews, and at most two stream candidates (recent members, those with a cover first), each a signed preview plus the article vector identity and publication time;
- the Collection vectors, as base64 Float32 arrays keyed by Collection id, or none when they could not be read.

`ContentRecommendationService.discoveryPool` runs the query and reads the Collection vectors; it no longer depends on the viewer. `ContentRecommendationService.discovery(pool, viewer)` orders Collections and articles: for an anonymous viewer by the base score with MMR, for a signed-in viewer after reading the candidates' article vectors when personalized, excluding subscribed Collections from the stream as before. Covers are signed once, when the pool is built.

Redis keeps two entries per environment, written together by one rebuild: the rendered anonymous page, which anonymous requests read alone, and the pool, which signed-in requests read. Both are fresh for 10 minutes, served stale while one rebuild runs, and kept for a day. A signed-in request with no pool, or when Redis fails, builds the pool itself and stores it, as an anonymous miss does today. The 44 beta Collections' vectors are 1,024 floats each, about 240 KB as base64, so a signed-in request reads about 380 KB from Redis instead of running the query and a Vectorize read.

A signed-in request runs the pool read, the subscription query and both preference reads (saved articles and subscriptions) concurrently, then reads the article vectors only when personalized. The saved-article preference still wins when both exist.

Keys are `discovery:{page,pool}:v4:<RUN_TYPE>:<RUN_ENV>` and `discovery:refresh:v4:<RUN_TYPE>:<RUN_ENV>`. Remote environments all run with `RUN_ENV=prod` and differ in `RUN_TYPE` (`dev`, `beta`, `prod`); local development runs with `RUN_ENV=development`. The `v3` entries expire on their own.

Where `serverTimingEnabled(env)` holds (every `RUN_TYPE` but `prod`), the controller adds `Server-Timing` entries `discovery_page` (the anonymous page read) or `discovery_pool`, `discovery_subscriptions`, `discovery_preference`, `discovery_article_vectors` and `discovery_total`, plus `discovery_cache` with `desc` `hit`, `stale` or `miss`. The Nitro route forwards the header under the same condition.

Alternatives considered: keeping signed-in requests fully live (the current cost); caching only the query rows (about 610 KB and still a Vectorize read for the Collection vectors).

## Anonymous HTML at the edge

A server middleware and a `render:response` hook, modeled on the public article cache (`server/middleware/share-cache.ts`, `server/plugins/share-cache.ts`), handle `GET /discovery`:

- A request with the session cookie (`COOKIE_TOKEN_NAME`) or an `Authorization` header bypasses the cache entirely and gets `Cache-Control: private, no-store`.
- Otherwise the key is `https://__dcache.slax__/discovery?host=<host>&locale=<locale>`. The locale follows the i18n module's detection for the `no_prefix` strategy: the `i18n_redirected` cookie when it names `zh` or `en`, else the first `Accept-Language` entry by quality whose primary subtag is `zh` or `en`, else `en`.
- A hit returns the cached HTML with `x-dcache: hit`. A miss renders as usual; the hook stores the HTML for 60 seconds only when the status is 200 and the rendered `<html lang>` equals the computed locale, so a detection mismatch can only skip the cache, never serve the wrong language.

The HTML contains no per-request values: the dateline comes from the API's `generated_at`, relative day labels render after mounting, and the canonical URL depends only on the host. The `_su` visitor cookie is set only for `/b` and `/c` visits. Sixty seconds adds at most that much to the API's 10-minute freshness.

## Engagement events

All events go through `eventLog` with `screen_name=discovery`; `platform`, `locale` and `client_version` are added by `eventLog`.

| Event | When | Properties |
| --- | --- | --- |
| `screen_viewed` | page mounted | `signed_in`, `personalized`, `referrer_host`, `utm_source`, `utm_medium`, `utm_campaign` (each at most 64 characters, omitted when absent) |
| `discovery_section_viewed` | a section first enters the upper 80% of the viewport | `section`: `lead`, `secondary`, `strip`, `wall`, `suggest` |
| `discovery_scroll_depth` | page height reached, each once | `depth`: 25, 50, 75, 100 |
| `discovery_strip_scrolled` | 800 ms after the strip stops scrolling, when its furthest fully visible item grew | `max_position` (0-based), `item_count` |
| `element_clicked` `discovery_article_open` | article title or image activated, including middle click | `bookmark_id`, `collection_id`, `placement` (`lead`, `secondary`, `strip`, `panel`), `position`, `match` |
| `element_clicked` `discovery_collection_open` | a cover or Collection chip opens the panel | `collection_id`, `placement` (`lead`, `secondary`, `strip`, `wall`) |
| `element_clicked` `discovery_collection_page_open` | the panel's link to `/c/<code>` | `collection_id` |
| `element_clicked` `discovery_subscribe_button` | existing subscribe click | `collection_id`, `placement` |
| `element_clicked` `discovery_sign_in_button`, `discovery_inbox_button`, `discovery_suggest_feedback`, `discovery_suggest_email` | top bar and suggestion actions | none |
| `discovery_panel_closed` | the panel closes, or the reader leaves Discover with it open | `collection_id`, `duration_ms` |
| `discovery_filter_used` | 1 s after typing stops, for a changed non-empty query | `query_length`, `result_count` |

The filter query text is not sent, because free text can contain personal data; its length and result count show whether the filter finds anything.

Article links use `eventEntryUrl('/b/<uuid>', 'discovery')`, and `/b/[id]` accepts `discovery` as an `opened_from`. A save on that page is already recorded (`element_clicked` `snapshot_save_button` with `source_bookmark_id`) and joins to the visit by device and bookmark. The panel's link uses `eventEntryUrl('/c/<code>', 'discovery')`, and `collection_opened` accepts `opened_from=discovery`, an additive value of `CollectionOpenedProperties`.

Subscription success remains the server `collection_subscribed` fact with Discover as the referrer.

## Sign-in attribution

`DiscoveryAuthAttribution` is `{ source_screen: 'discovery', presentation: 'modal', trigger_element_id: 'discovery_subscribe_button' | 'discovery_sign_in_button' | 'discovery_suggest_feedback', collection_id? }`, added to `LoginModalAttribution` and `WebAuthAttribution`. The subscribe button passes it with the Collection code; the top-bar sign-in and the suggestion action pass it without one. `LoginModal` already records `screen_viewed` with `screen_name=signup` and the attribution; `GoogleLoginButton` records its click for this shape as for the Collection and snapshot shapes; the `/auth` callback schema and `parseWebAuthAttribution` accept it with the same code rule as Collection attribution (alphanumeric, 1–64). Like Collection attribution, it is not passed to Apple, whose parser accepts only snapshot and HackerLinks attribution.

## Verification

Unit tests cover the pool split, the signed-in path without the member query, cache keys, Server-Timing, the HTML cache key and bypass, each event and the attribution parsers. The running environment exercises anonymous and signed-in requests with timing headers, HTML cache hits per language and the bypass, and the events in the browser's network log. Warehouse records and the event dictionary are outside this repository and are recorded as not verified.
