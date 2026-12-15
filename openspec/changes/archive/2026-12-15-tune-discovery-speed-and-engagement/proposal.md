# Proposal

## Why

Discover shipped to beta on December 9, 2026 (`add-public-collection-discovery`). Measured there, signed-in requests are slow and the team cannot yet see how visitors use the page:

- In the hour after the beta release, `reader-ai-beta` served Discover at a wall time of 85 ms at P50 (anonymous Redis hits) but 3.0 s at P90 and 5.1 s at P99, with 217 ms CPU at P90. Every signed-in request reruns the 20-members-per-Collection query, then reads Collection vectors, then article vectors, each stage waiting for the previous one, and reads the two preference vectors one after the other.
- Anonymous visitors already get the API page from Redis, but the 250 KB HTML is rendered for every request (`cf-cache-status: DYNAMIC`).
- The anonymous cache key uses `RUN_ENV`, which is `prod` on every remote environment, so the test, beta and production Workers share one key in a shared Redis database.
- Only `screen_viewed`, the Collection panel open and the subscribe click are recorded. Article opens, scrolling, the article strip, the filter, sign-in from Discover and the saves and sign-ups that follow cannot be attributed to Discover.

The change requester asked on December 10, 2026 to speed up signed-in requests by reusing the shared Collection pool (option 2 of the review), to cache the anonymous HTML at the edge (option 4), and to record visits, opens, swipes, scrolling, saves and sign-ins.

## What Changes

- The anonymous build also stores a viewer-independent pool in Redis: eligible Collections with their statistics and previews, at most two stream candidates per Collection and the Collection vectors. A signed-in request reads that pool, its subscriptions and both preference vectors concurrently, then only the candidates' article vectors, so it no longer queries the Collection members. Signed-in pages therefore show publisher additions with the same delay of about 10 minutes as anonymous pages; subscription state and personal ranking stay live.
- Cache keys include `RUN_TYPE` and `RUN_ENV`, so environments never share an entry.
- On environments other than production, the Discover API response carries `Server-Timing` for its stages, and the Nitro route forwards it.
- The `/discovery` HTML for requests without a session cookie or `Authorization` header is kept in the edge cache for 60 seconds per host and page language.
- Discover records first-party events for the visit and its entry source, section views, scroll depth, strip scrolling, Collection panel opens and closes, article opens, filter use, sign-in and Inbox clicks, and the topic-suggestion actions. Article links carry the existing entry hint, so `bookmark_opened` reports `opened_from=discovery` and saves on that page can be joined to the visit; the panel's link to the Collection page reports `opened_from=discovery` on `collection_opened`. Sign-in prompts opened on Discover carry a Discover `auth_attribution`, so the sign-in modal view, the Google click and the server's `user_created` and `user_logged_in` facts identify Discover.

## Capabilities

### Modified Capabilities

- `collection-discovery`: signed-in pages are computed over the shared pool, the anonymous HTML is edge-cached, and Discover engagement and sign-in attribution are recorded. The capability's first requirements are still in the unarchived `add-public-collection-discovery` change, so that change is archived first and this one after it.

## Impact

- API: `ContentRecommendationService` and its orchestrator, the Redis cache repository, the Discover controller, `utils/authAttribution.ts`, with tests. `RUNTIME_KEYS.ai` lists `RUN_TYPE`, which every AI Worker already holds.
- Contracts: additive `DiscoveryAuthAttribution` in `events.ts`, and `discovery` as an `opened_from` value of `collection_opened`.
- Web: the Discover page and components, a Discover HTML cache middleware and render hook, the Nitro Discover route, the sign-in modal, Google button and `/auth` callback schema, the article page's allowed entry hints, with tests.
- No schema, dependency or configuration change. The event-tracking dictionary in the analytics repository is not in this repository; registering the new events and properties there, and verifying warehouse records, follow this change.
